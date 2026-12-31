import { type Color, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2 } from "three";
import { OUTER_RADIUS } from "./shell";

/** How far it reaches out from the shell, half its height, and how round its edges are. */
const BAND = { out: 1, half: 0.42, round: 0.16 };
/** It is moulded in this many lengths, with a fine groove between them, so deep. */
const LENGTHS = 10;
const GAP = 0.003;
const GROOVE = 0.03;

/** The solid band around the outside of the shell, where a player's hands go. */
export function createRing(color: Color): Group {
  const inner = OUTER_RADIUS - 0.05;
  const outer = OUTER_RADIUS + BAND.out;
  const corner = (y: number, from: number) =>
    [0, 22.5, 45, 67.5, 90].map((degrees) => {
      const a = ((from + degrees) * Math.PI) / 180;
      return new Vector2(outer - BAND.round + BAND.round * Math.cos(a), y + BAND.round * Math.sin(a));
    });
  const profile = [
    new Vector2(inner, -BAND.half),
    ...corner(BAND.round - BAND.half, -90),
    // A shallow step along its outer face, as where a mould parts.
    new Vector2(outer, -0.03),
    new Vector2(outer - 0.05, 0),
    new Vector2(outer, 0.03),
    ...corner(BAND.half - BAND.round, 0),
    new Vector2(inner, BAND.half),
  ];
  const material = new MeshStandardMaterial({ color, roughness: 0.3 });
  const ring = new Group();
  const turn = (2 * Math.PI) / LENGTHS;
  const geometry = new LatheGeometry(profile, 16, 0, turn - GAP);
  for (let i = 0; i < LENGTHS; i++) {
    const length = new Mesh(geometry, material);
    length.rotation.y = i * turn;
    length.castShadow = length.receiveShadow = true;
    ring.add(length);
  }
  // The bottom of the grooves, or the white page would shine through.
  const middle = (inner + outer) / 2;
  const within = profile.map(({ x, y }) => new Vector2(x - Math.sign(x - middle) * GROOVE, y - Math.sign(y) * GROOVE));
  ring.add(new Mesh(new LatheGeometry(within, 160), material));
  return ring;
}
