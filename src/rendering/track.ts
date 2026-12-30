import { BufferAttribute, BufferGeometry, Color, Group, Mesh } from "three";
import type { Pose, Vec3 } from "../simulation";
import { type Piece, type Track, buildTrack } from "../track";
import { lightBetween } from "./bounce";
import { FADED_OPACITY, type FadingMesh } from "./fade";
import { type Plastic, createPlastic, createSurroundings } from "./plastic";

const COLORS: Record<Piece["color"], number> = {
  coral: 0xee6651,
  teal: 0x12948f,
  marigold: 0xf2a117,
  "off-white": 0xf1ebdf,
  steel: 0xb9b8b5,
};
const INK = { pale: new Color(0xfbf6ea), dark: new Color(0x2a4a50) };

export interface TrackModel {
  group: Group;
  /** One mesh, with its own material, for every piece of the track. */
  pieces: FadingMesh[];
  /** Place the moving parts, as the simulation's state gives them. */
  move(parts: readonly Pose[]): void;
  /** Say where in the room the marble is, for it shades what it lies on. */
  shadeNear(marble: Vec3): void;
  setShadowSamples(count: number): void;
}

export function createTrackModel(track: Track): TrackModel {
  const group = new Group();
  const built = buildTrack(track.sections);
  const parts = built.parts.map(() => new Group());
  if (parts.length > 0) group.add(...parts);
  const surroundings = createSurroundings();
  const colors = built.pieces.map((piece) => new Color(COLORS[piece.color]));
  const seen = lightBetween(built.pieces.map((shape, i) => ({ shape, color: colors[i]! })));

  const pieces = built.pieces.map((piece, i) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(piece.vertices, 3));
    geometry.setAttribute("normal", new BufferAttribute(piece.normals, 3));
    geometry.setAttribute("strip", new BufferAttribute(piece.strip, 4));
    geometry.setAttribute("seen", new BufferAttribute(seen[i]!, 4));
    geometry.setIndex(new BufferAttribute(piece.indices, 1));
    const material = createPlastic(surroundings, {
      color: colors[i]!,
      number: piece.number && { ...piece.number, ink: piece.color === "off-white" ? INK.dark : INK.pale },
      from: piece.strip[1]!,
      to: piece.strip.at(-3)!,
      seams: piece.seams,
      metal: piece.color === "steel",
    });
    const mesh = new Mesh<BufferGeometry, Plastic>(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${piece.section}${piece.fitting ? `'s ${piece.fitting}` : ""}, step ${piece.step}`;
    (piece.part === null ? group : parts[piece.part]!).add(mesh);
    return mesh;
  });
  pieces.forEach((mesh, i) => {
    const before = built.pieces[i - 1]?.continues ? pieces[i - 1] : undefined;
    const after = built.pieces[i]!.continues ? pieces[i + 1] : undefined;
    const solidity = (neighbour?: Mesh<BufferGeometry, Plastic>) =>
      neighbour ? (neighbour.material.opacity - FADED_OPACITY) / (1 - FADED_OPACITY) : 0;
    mesh.onBeforeRender = () => {
      mesh.material.neighbours.set(solidity(before), solidity(after));
    };
  });
  return {
    group,
    pieces,
    move(poses) {
      poses.forEach(({ position, orientation }, i) => {
        parts[i]!.position.copy(position);
        parts[i]!.quaternion.copy(orientation);
      });
    },
    shadeNear(marble) {
      surroundings.marble.value.copy(marble);
    },
    setShadowSamples(count) {
      surroundings.shadowSamples.value = count;
    },
  };
}
