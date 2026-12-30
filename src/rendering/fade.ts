import {
  type BufferGeometry,
  Color,
  CustomBlending,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  NormalBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Sphere,
  SrcAlphaFactor,
  Triangle,
  Vector3,
} from "three";
import { MARBLE_RADIUS } from "../dimensions";
import type { Vec3 } from "../simulation";

/** Anything that can fade: a mesh whose material no other mesh uses. */
export type FadingMesh = Mesh<BufferGeometry, MeshStandardMaterial>;

export const FADED_OPACITY = 0.25;
/** How far a faded piece's color goes towards white. */
const PALER = 0.1;
/** How much of its color a faded piece gives off, or in shadow it would look gray. */
const GLOW = 0.7;
/** Seconds to fade fully in or out. */
const DURATION = 0.2;

/**
 * A piece begins to block where it covers more than a sliver of the marble's disc,
 * and must clear it by a margin before it stops, so that a trembling marble makes
 * no flicker.
 */
const COVERS = MARBLE_RADIUS * 0.9;
const CLEARS = MARBLE_RADIUS + 0.12;

/** Centimetres between the marble and a piece that begins to hold it up. */
const TOUCH = 0.05;
/** It must be this far away before it stops, so that small bounces do not count. */
const LEFT = 0.3;
/** How nearly upward a surface must face, and push, to hold the marble up. 1 is straight up. */
const UPWARD = 0.25;

interface Piece {
  mesh: FadingMesh;
  depth: Mesh;
  color: Color;
  pale: Color;
  emissive: Color;
  glow: Color;
  blocks: boolean;
  supports: boolean;
  /** From 0 for solid to 1 for faded. */
  faded: number;
}

export interface Fade {
  /**
   * Choose which pieces block the view from `eye` to the marble, and ease them
   * all towards how they should look. World matrices must be up to date.
   */
  update(view: { eye: Vec3; marble: Vec3; zoomedIn: boolean; elapsed: number }): void;
  /** Call `draw` with every piece at its solid look, whatever its fade. */
  whileSolid(draw: () => void): void;
  /** Call `draw` with every piece set up to fade, so nothing is compiled during play. */
  whileReady(draw: () => void): void;
}

/**
 * Fades the pieces that hide the marble. Only their look changes: they still
 * cast shadows, which ignore opacity.
 */
export function createFade(meshes: readonly FadingMesh[]): Fade {
  // Draws nothing, but keeps a faded piece's own far sides, and other faded
  // pieces behind it, from showing through. So the marble is never behind more
  // than one layer. Set back slightly, or it would hide the piece itself.
  const depthOnly = new MeshBasicMaterial({
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const pieces = meshes.map((mesh): Piece => {
    const depth = new Mesh(mesh.geometry, depthOnly);
    // Before every faded piece, which come after everything solid.
    depth.renderOrder = 10;
    depth.visible = false;
    mesh.add(depth);
    const color = mesh.material.color.clone();
    const emissive = mesh.material.emissive.clone();
    return {
      mesh,
      depth,
      color,
      pale: color.clone().lerp(new Color(1, 1, 1), PALER),
      emissive,
      glow: color.clone().multiplyScalar(GLOW),
      blocks: false,
      supports: false,
      faded: 0,
    };
  });

  return {
    update({ eye, marble, zoomedIn, elapsed }) {
      if (zoomedIn) judge(pieces, new Vector3().copy(eye), new Vector3().copy(marble));
      for (const piece of pieces) {
        const target = zoomedIn && piece.blocks && !piece.supports ? 1 : 0;
        if (piece.faded === target) continue;
        const step = elapsed / DURATION;
        piece.faded =
          target > piece.faded ? Math.min(1, piece.faded + step) : Math.max(0, piece.faded - step);
        setBlending(piece, piece.faded > 0);
        setLook(piece, piece.faded);
      }
    },
    whileSolid(draw) {
      const changed = pieces.filter((piece) => piece.faded > 0);
      for (const piece of changed) setLook(piece, 0);
      draw();
      for (const piece of changed) setLook(piece, piece.faded);
    },
    whileReady(draw) {
      for (const piece of pieces) setBlending(piece, true);
      draw();
      for (const piece of pieces) setBlending(piece, piece.faded > 0);
    },
  };
}

function setLook({ mesh, color, pale, emissive, glow }: Piece, faded: number) {
  // Slow at both ends.
  const amount = faded * faded * (3 - 2 * faded);
  mesh.material.opacity = 1 + (FADED_OPACITY - 1) * amount;
  mesh.material.color.lerpColors(color, pale, amount);
  mesh.material.emissive.lerpColors(emissive, glow, amount);
}

function setBlending({ mesh, depth }: Piece, on: boolean) {
  if (depth.visible === on) return;
  depth.visible = on;
  mesh.renderOrder = on ? 11 : 0;
  // Never `transparent`, or it would vanish where it is seen through the shell.
  Object.assign(mesh.material, {
    blending: on ? CustomBlending : NormalBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    needsUpdate: true,
  });
}

/** Works out which pieces block the view of the marble, and which hold it up. */
function judge(pieces: readonly Piece[], eye: Vector3, marble: Vector3) {
  // The marble as the eye sees it: straight ahead, `distance` away along -z.
  const look = new Matrix4().lookAt(eye, marble, new Vector3(0, 1, 0)).setPosition(eye).invert();
  const distance = eye.distanceTo(marble);
  for (const piece of pieces) {
    piece.blocks = covers(piece.mesh, look, distance, piece.blocks ? CLEARS : COVERS);
    piece.supports = holdsUp(piece.mesh, marble, piece.supports ? LEFT : TOUCH);
  }
}

const triangle = new Triangle();
const flat = new Triangle();
const nearest = new Vector3();
const facing = new Vector3();
const middle = new Vector3();
const ORIGIN = new Vector3();
const matrix = new Matrix4();

/**
 * Whether any of the mesh is seen in front of the marble, within `radius` of the
 * middle of its disc. `look` takes the world to the eye's own axes.
 */
function covers(mesh: Mesh, look: Matrix4, distance: number, radius: number): boolean {
  matrix.multiplyMatrices(look, mesh.matrixWorld);
  const bounds = boundsOf(mesh);
  middle.copy(bounds.center).applyMatrix4(matrix);
  if (middle.z - bounds.radius > 0 || -middle.z - bounds.radius > distance) return false;
  if (Math.hypot(middle.x, middle.y) > bounds.radius + radius) return false;

  return someTriangle(mesh, () => {
    for (const corner of [triangle.a, triangle.b, triangle.c]) corner.applyMatrix4(matrix);
    triangle.getNormal(facing);
    // Only its near sides are drawn.
    if (facing.dot(triangle.a) >= 0) return false;
    // Its outline, as projected onto the marble's disc.
    flat.copy(triangle);
    for (const corner of [flat.a, flat.b, flat.c]) corner.multiplyScalar(-distance / corner.z).setZ(0);
    flat.closestPointToPoint(ORIGIN, nearest);
    const aside = nearest.length();
    if (aside > radius) return false;
    // How far away it is there, against how far the front of the marble is.
    nearest.z = -distance;
    const depth = (distance * facing.dot(triangle.a)) / facing.dot(nearest);
    return depth < distance - Math.sqrt(Math.max(0, MARBLE_RADIUS ** 2 - aside ** 2));
  });
}

/** Whether some part of the mesh within `reach` of the marble is beneath it. */
function holdsUp(mesh: Mesh, marble: Vector3, reach: number): boolean {
  matrix.copy(mesh.matrixWorld).invert();
  const centre = middle.copy(marble).applyMatrix4(matrix);
  const bounds = boundsOf(mesh);
  const limit = MARBLE_RADIUS + reach;
  if (bounds.center.distanceTo(centre) > bounds.radius + limit) return false;

  // Gravity always pulls down the screen, whichever way the piece is turned.
  const up = new Vector3(0, 1, 0).transformDirection(matrix);
  return someTriangle(mesh, () => {
    if (triangle.getNormal(facing).dot(up) < UPWARD) return false;
    triangle.closestPointToPoint(centre, nearest);
    nearest.subVectors(centre, nearest);
    const distance = nearest.length();
    return distance < limit && nearest.dot(up) > UPWARD * distance;
  });
}

function boundsOf({ geometry }: Mesh): Sphere {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  return geometry.boundingSphere!;
}

/** Puts each of the mesh's triangles in `triangle` in turn, until `test` is true of one. */
function someTriangle({ geometry }: Mesh, test: () => boolean): boolean {
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const count = index ? index.count : position.count;
  const corner = (i: number) => (index ? index.getX(i) : i);
  for (let i = 0; i < count; i += 3) {
    triangle.setFromAttributeAndIndices(position, corner(i), corner(i + 1), corner(i + 2));
    if (test()) return true;
  }
  return false;
}
