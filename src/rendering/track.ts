import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from "three";
import { type Track, type TrackColor, buildTrack } from "../track";
import type { FadingMesh } from "./fade";

const COLORS: Record<TrackColor, number> = {
  coral: 0xf0705a,
  teal: 0x1f9e97,
  marigold: 0xf2a81d,
  "off-white": 0xf3eee3,
};

/** One mesh, with its own material, for every piece of the track. */
export function createTrackPieces(track: Track): FadingMesh[] {
  return buildTrack(track.sections).pieces.map((piece) => {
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
    return mesh;
  });
}
