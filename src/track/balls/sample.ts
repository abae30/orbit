import { type Section, type Station, type Track, restingOn } from "../index";
import { type Plane, arc, circle, fence, plate, rivet, slot, tube } from "../mouldings";

/** Shows how each of the moulded parts is made. It is no maze: only the first lane leads anywhere. */
const level: Plane = { at: { x: 0, y: 0, z: 0 }, heading: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };
const spot = (x: number, y: number, z: number, heading: [number, number, number], extra: Partial<Station> = {}): Station => ({
  at: { x, y, z },
  heading: { x: heading[0], y: heading[1], z: heading[2] },
  up: { x: 0, y: 1, z: 0 },
  width: 1.5,
  rim: 0,
  lips: [0.35, 0.35],
  ...extra,
});

const lane: Section = {
  name: "edge lane",
  color: "yellow",
  steps: 3,
  stations: [
    spot(-3, 0, 6.5, [-1, 0, -0.4], { lips: [0.35, 0.35] }),
    spot(-6.6, 0, 3, [-0.4, 0, -1]),
    spot(-6.8, 0, -2, [0.3, 0, -1]),
    spot(-4, 0, -5.8, [1, 0, -0.5]),
  ],
  mouldings: [
    // A thin plate with slots cut through it, so that one sees past it.
    plate({ ...level, at: { x: 0, y: -0.02, z: 0 } }, "yellow", arc(0, 0, 6, 0, 360).slice(0, -1), [
      slot(0, 0, 4.9, 0.5, 200, 330),
      slot(0, 0, 3.9, 0.5, 200, 330),
      circle(2.5, 2.5, 1.6),
    ]),
    fence(level, "yellow", arc(-1.5, 2.2, 1.3, 20, 300), 0.4),
    rivet({ x: 4.6, y: -0.02, z: -3 }, { x: 0, y: 1, z: 0 }),
    tube({ x: 1.2, y: 0.9, z: 3 }, { x: 1, y: 0, z: 0 }, "purple", 0.85, 1.02, 0.5),
  ],
};

/** Leaves the plate, climbs and turns on to its side: the marble must be brought round with it. */
const band: Section = {
  name: "band",
  color: "lime",
  steps: 2,
  stations: [
    lane.stations.at(-1)!,
    spot(0, 1.6, -7, [1, 0.5, 0.1], { up: { x: -0.3, y: 0.8, z: 0.6 } }),
    spot(4, 4.5, -5, [0.7, 0.6, 0.6], { up: { x: -0.4, y: 0, z: 0.9 } }),
  ],
};
const rail: Section = {
  name: "thin rail",
  color: "purple",
  steps: 1,
  // Narrower than the marble, which then rides on its two lips.
  stations: [
    spot(6.5, 3.6, -3, [0.3, 0, 1], { width: 0.42, lips: [0.2, 0.2] }),
    spot(7, 3.6, 1, [-0.1, 0, 1], { width: 0.42, lips: [0.2, 0.2] }),
    spot(5.2, 3.6, 5, [-0.7, 0, 0.7], { width: 0.42, lips: [0.2, 0.2] }),
  ],
};
const dish: Section = {
  name: "dish",
  color: "purple",
  steps: 1,
  stations: [spot(1.5, 3, 4, [-1, 0, 0], { up: { x: -0.2, y: 1, z: 0.25 } })],
  form: { kind: "dish", radius: 1.6, wall: 0.6, gaps: [{ at: 0, wide: 50 }] },
};

export const sample: Track = { start: restingOn(lane.stations[0]!), ring: "purple", sections: [lane, band, rail, dish] };
