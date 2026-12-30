import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import type { Pose } from "../simulation";
import { type Track, type TrackColor, buildTrack } from "../track";
import type { FadingMesh } from "./fade";

const COLORS: Record<TrackColor, number> = {
  coral: 0xf0705a,
  teal: 0x1f9e97,
  marigold: 0xf2a81d,
  "off-white": 0xf3eee3,
};

export interface TrackModel {
  group: Group;
  /** One mesh, with its own material, for every piece of the track. */
  pieces: FadingMesh[];
  /** Place the moving parts, as the simulation's state gives them. */
  move(parts: readonly Pose[]): void;
}

export function createTrackModel(track: Track): TrackModel {
  const group = new Group();
  const built = buildTrack(track.sections);
  const parts = built.parts.map(() => new Group());
  if (parts.length > 0) group.add(...parts);
  const pieces = built.pieces.map((piece) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(piece.vertices, 3));
    geometry.setAttribute("normal", new BufferAttribute(piece.normals, 3));
    geometry.setIndex(new BufferAttribute(piece.indices, 1));
    const mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({ color: COLORS[piece.color], roughness: 0.45 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${piece.section}, step ${piece.step}`;
    (piece.part === null ? group : parts[piece.part]!).add(mesh);
    return mesh;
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
  };
}
