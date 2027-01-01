import {
  Color,
  CustomBlending,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  SrcAlphaFactor,
  Vector3,
} from "three";
import type { Progress } from "../simulation";

/** The track's colors as paper. Off-white is a creamier one, or it would be lost against the white page. */
const PAPER = [0xee6651, 0x12948f, 0xf2a117, 0xe9dcc0];
/** Pieces on a tall phone. A wide window gets more, up to the most. */
const FEWEST = 42;
const MOST = 60;
/** Share of the pieces that fall behind the maze ball. The others fall in front of it. */
const BEHIND = 0.62;
/** Depths they fall at, in centimetres from the middle of the maze ball: clear of the shell, however it is shaken. */
const DEPTH = { from: 14.5, to: 21 };
/**
 * Seconds over which pieces are let go, and that each takes to cross the window.
 * Some are let go before the fall begins, so that they show the moment it does.
 */
const RELEASE = { from: -0.6, to: 1.4 };
const CROSSING = { from: 4.6, to: 5.8 };
/** Seconds of fading in, staying and fading out, for players who asked for less motion. */
const STILL = { in: 0.25, stay: 2, out: 1.6 };
/** Longest that one frame may move pieces, in seconds, so that a pause does not make them jump. */
const LONGEST_FRAME = 0.1;
/** Back at or before this share of the way to the finish, the player is on another run. */
const ANOTHER_RUN = 0.7;

/** What the camera sees at present. */
export interface Sight {
  /** From the camera to the middle of the maze ball, in centimetres. */
  distance: number;
  /** Of half the camera's upright angle of view, before zooming. */
  tangent: number;
  aspect: number;
  zoom: number;
  /** How far the picture is slid, in halves of the window, y up. */
  shift: { x: number; y: number };
  /** Degrees by which the browser has turned the page on the screen. */
  pageAngle: number;
}

/**
 * Thin paper glows with light that falls on its other side. Without this, pieces
 * turned away from the light look muddy instead of colored.
 */
const GLOW = /* glsl */ `
  #include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse += 0.8 * saturate(-dot(normal, directionalLights[0].direction))
      * directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb);
  #endif
`;

interface Piece {
  /** Where across the window it falls, from -1 to 1. */
  across: number;
  /** Where it stays when it does not fall, from -1 to 1. */
  up: number;
  depth: number;
  size: Vector3;
  after: number;
  crossing: number;
  /** Swings to and fro: how far in centimetres, how fast and from where in the swing. */
  sway: { reach: number; pace: number; phase: number };
  tumble: { pace: number; phase: number };
  heading: { pace: number; phase: number };
}

const between = (from: number, to: number) => from + (to - from) * Math.random();
const eitherWay = (size: number) => (Math.random() < 0.5 ? -size : size);

function cutPieces(count: number, behind: number): Piece[] {
  // Steps of the golden ratio spread any number of pieces evenly without a pattern.
  const offset = Math.random();
  const spread = (i: number) => ((offset + i * 0.618034) % 1) * 2 - 1;
  return Array.from({ length: count }, (_, i) => {
    const length = between(0.55, 0.82);
    const depth = between(DEPTH.from, DEPTH.to);
    return {
      across: spread(i) * 1.02,
      up: ((i + Math.random()) / count) * 2 - 1,
      depth: i < behind ? -depth : depth,
      size: new Vector3(length, length * between(0.5, 0.75), length),
      // Evenly over the release, in an order that has nothing to do with where they fall.
      after: RELEASE.from + (RELEASE.to - RELEASE.from) * ((offset + i * 0.754878) % 1),
      crossing: between(CROSSING.from, CROSSING.to),
      sway: { reach: between(0.4, 1.3), pace: between(1.6, 2.8), phase: between(0, 2 * Math.PI) },
      tumble: { pace: eitherWay(between(1.2, 3.6)), phase: between(0, 2 * Math.PI) },
      heading: { pace: eitherWay(between(0.2, 0.9)), phase: between(0, 2 * Math.PI) },
    };
  });
}

/** One small rectangle of paper, a little curled. */
function paperShape(): PlaneGeometry {
  const shape = new PlaneGeometry(1, 1, 6, 1);
  const at = shape.attributes.position!;
  for (let i = 0; i < at.count; i++) at.setZ(i, 0.35 * at.getX(i) ** 2);
  shape.computeVertexNormals();
  return shape;
}

/**
 * Paper pieces that drift down outside the shell once the marble has arrived in the
 * finish cup. They keep to the window and not to the room, so that they fall
 * as gently and fill it as evenly however it is zoomed.
 */
export function createConfetti(prefersStill: () => boolean) {
  const material = new MeshStandardMaterial({
    roughness: 0.75,
    side: DoubleSide,
    // Not `transparent`, or the pieces behind the maze ball would not show through the shell.
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_end>", GLOW);
  };
  const paper = new InstancedMesh(paperShape(), material, MOST);
  for (let i = 0; i < MOST; i++) {
    paper.setColorAt(i, new Color(PAPER[i % PAPER.length]));
    paper.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
  }
  paper.frustumCulled = false;
  // Before the shell's far side, which dims what is behind it.
  paper.renderOrder = -1.5;
  // The shell looks through a picture of what it holds and what is behind it, drawn apart
  // from the canvas. Pieces in front do not belong in it, so they come last and are left out.
  let behind = 0;
  let count = MOST;
  paper.onBeforeRender = (renderer) => {
    paper.count = renderer.getRenderTarget() ? behind : count;
  };
  paper.onAfterRender = () => {
    paper.count = count;
  };
  // A group, so that hiding everything else for a moment does not bring back cleared paper.
  const object = new Group();
  object.add(paper);

  let pieces: Piece[] = [];
  let still = false;
  let time = 0;
  /** The step of the finish that was last celebrated, until another run begins. */
  let celebrated: number | null = null;
  // The very first picture holds pieces of no size, so that the graphics card is
  // ready for them and the first to fall do not make a frame late.
  let ready = false;

  const matrix = new Matrix4();
  const place = new Vector3();
  const turned = new Quaternion();
  const angles = new Euler();

  function celebrate(aspect: number) {
    if (pieces.length > 0) return;
    count = Math.round(Math.min(MOST, FEWEST * Math.max(1, Math.sqrt(aspect / 0.6))));
    still = prefersStill();
    // Those that stay where they are must never cover the marble.
    behind = still ? count : Math.round(count * BEHIND);
    pieces = cutPieces(count, behind);
    paper.count = count;
    paper.visible = true;
    time = 0;
  }

  function end() {
    pieces = [];
    paper.visible = false;
  }

  function lay(sight: Sight) {
    const page = (-sight.pageAngle * Math.PI) / 180;
    const cos = Math.cos(page);
    const sin = Math.sin(page);
    // Drawn a little larger close up, but not so large as to be in the way.
    const scale = 1 / Math.sqrt(sight.zoom);
    pieces.forEach((piece, i) => {
      const high = ((sight.distance - piece.depth) * sight.tangent) / sight.zoom;
      const wide = high * sight.aspect;
      // The window as the phone is held, which is how gravity goes.
      const halfWide = Math.abs(cos) * wide + Math.abs(sin) * high;
      const halfHigh = Math.abs(sin) * wide + Math.abs(cos) * high;
      const middle = {
        x: cos * sight.shift.x * wide - sin * sight.shift.y * high,
        y: sin * sight.shift.x * wide + cos * sight.shift.y * high,
      };
      const { sway, tumble, heading } = piece;
      const t = still ? 0 : time - piece.after;
      const swing = sway.phase + sway.pace * t;
      // Room for a whole piece beyond either edge.
      const edge = halfHigh + 1.2 * scale;
      place.set(
        middle.x + piece.across * halfWide + (still ? 0 : sway.reach * scale * Math.sin(swing)),
        middle.y + (still ? piece.up * halfHigh : edge * (1 - 2 * Math.min(1, Math.max(0, t / piece.crossing)))),
        piece.depth,
      );
      // It leans into each swing, as a falling leaf does.
      angles.set(tumble.phase + tumble.pace * t, heading.phase + heading.pace * t, 0.6 * Math.cos(swing));
      matrix.compose(place, turned.setFromEuler(angles), piece.size.clone().multiplyScalar(scale));
      paper.setMatrixAt(i, matrix);
    });
    paper.instanceMatrix.needsUpdate = true;
  }

  return {
    object,
    /** Move on by the seconds since the last call, beginning a fall if the marble has just finished. */
    follow({ status, step }: Progress, elapsed: number, sight: Sight) {
      if (!ready) ready = true;
      else if (pieces.length === 0) paper.visible = false;
      if (status === "finished") {
        if (celebrated === null) celebrate(sight.aspect);
        celebrated = step;
      } else if (celebrated !== null && step <= celebrated * ANOTHER_RUN) {
        celebrated = null;
      }
      if (pieces.length === 0) return;

      time += Math.min(elapsed, LONGEST_FRAME);
      if (still) {
        const left = STILL.in + STILL.stay + STILL.out - time;
        const shown = Math.max(0, Math.min(1, time / STILL.in, left / STILL.out));
        material.opacity = shown * shown * (3 - 2 * shown);
        if (left <= 0) return end();
      } else {
        material.opacity = 1;
        if (pieces.every(({ after, crossing }) => time > after + crossing)) return end();
      }
      lay(sight);
    },
    /** Let a fall begin without a finish, unless one is under way. */
    celebrate,
    /** Whether any pieces are showing. */
    falling: () => pieces.length > 0,
    /** Take away all pieces at once. The next finish has its own. */
    clear() {
      end();
      celebrated = null;
    },
  };
}
