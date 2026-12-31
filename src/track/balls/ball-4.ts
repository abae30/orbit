import { SHELL_RADIUS } from "../../dimensions";
import { type Vec3, add, conjugate, dot, fromUpTo, length, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Section, type Station, type Track, type TrackColor, restingOn } from "../index";
import { seesaw } from "../mainstays";
import { home, moulded } from "../moulded";
import { type Flat, type Moulding, type Plane, arc, circle, fence, onPlane, plate, rivet, slot, tube } from "../mouldings";
import { swingingCarrier } from "../moving-obstacles";
import { frame, paddleWheel, swingDoor, trapdoor, turnstile } from "./ball-4-machines";

/**
 * The machine. Five moving parts, each at another height and side of the ball, with lanes and
 * straps between them. From home in front, down the right side to a seesaw low at the back; up
 * the left wall to a carrier that swings beneath the top; down the right wall into a turnstile;
 * along a thin rail around the back and down to the great paddle wheel in the middle; then
 * through a trapdoor and around a corkscrew to the cup at the bottom.
 */
export const name = "The machine";

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const UP = v(0, 1, 0);

interface Shape {
  width: number;
  lips: Edges;
}
interface Place extends Partial<Shape> {
  at: Vec3;
  up?: Vec3;
  /** Worked out from its neighbours where left out. */
  heading?: Vec3;
}

/** Moulded track through a row of places. */
function track(places: readonly Place[], shape: Shape): Station[] {
  const ups = places.map(({ up }) => unit(up ?? UP));
  const spots = places.map(({ at }) => at);
  const across = (points: readonly Vec3[], i: number) => subtract(points[Math.min(points.length - 1, i + 1)]!, points[Math.max(0, i - 1)]!);
  return places.map((place, i): Station => {
    let far = 0;
    for (let k = Math.max(0, i - 1); k < Math.min(places.length - 1, i + 1); k++) far += length(subtract(spots[k + 1]!, spots[k]!));
    return {
      at: place.at,
      heading: unit(place.heading ?? across(spots, i)),
      up: ups[i]!,
      rolling: scale(across(ups, i), 1 / far),
      rim: 0,
      width: place.width ?? shape.width,
      lips: place.lips ?? shape.lips,
    };
  });
}

/** How far out a strap runs along the shell: far enough in that a loose marble passes behind it. */
const STRAP = 8.2;
/** A place on a strap that lies along the shell, facing the middle. */
const along = (x: number, y: number, z: number, far = STRAP): Place => {
  const out = unit(v(x, y, z));
  return { at: scale(out, far), up: scale(out, -1) };
};
const lane: Shape = { width: 1.5, lips: [0.45, 0.45] };
const strap: Shape = { width: 1.5, lips: [0.65, 0.65] };

// ---- What holds it together ----

const RIM = SHELL_RADIUS - 0.02;
/** A square peg from some plastic straight out to the shell. It starts at `from`, which should lie inside that plastic. */
function peg(from: Vec3, color: TrackColor, facing: Vec3 = UP, wide = 0.8, thick = 0.5): Moulding {
  const out = unit(from);
  const up = unit(subtract(facing, scale(out, dot(facing, out))));
  const [half, near] = [wide / 2, length(from)];
  return plate({ at: scale(up, thick / 2), heading: out, up }, color, [[-half, near], [half, near], [half, RIM - 0.25], [half - 0.12, RIM], [0.12 - half, RIM], [-half, RIM - 0.25]], [], thick);
}
/** The same from beneath the floor of some track. */
function pegged(on: Station, color: TrackColor, wide = 0.8): Moulding {
  const { place, above, right, ahead } = frame(on);
  const root = place(0, -0.2);
  const out = unit(root);
  // Where it leaves aslant, it starts lower, so that no corner of it comes up through the floor.
  const rises = (wide / 2) * Math.abs(dot(out, right)) + 0.25 * Math.abs(dot(out, ahead)) - 0.1;
  return peg(add(root, scale(out, Math.max(0, rises / Math.max(0.3, -dot(out, above))))), color, on.heading, wide);
}
/** A pair of rivets side by side through the floor of some track, seen from behind it. */
const riveted = (on: Station, back = 0, deep = 0.3): Moulding[] => {
  const { place, above } = frame(on);
  return [0.42, -0.42].map((aside) => rivet(place(back, -deep, aside), scale(above, -1), 0.2));
};
/** A hoop that stands over some track, for the marble to pass through. */
const hoop = (on: Station, color: TrackColor, inner = 1.02): Moulding => {
  const { place, ahead } = frame(on);
  return tube(place(-0.2, 0.42), ahead, color, inner, inner + 0.17, 0.4, 40);
};

// ---- Home, and down the right side ----

/** Home, the lane down the right side and the seesaw all lie in one plane that slopes to the back, and are level when play begins. */
const SLOPE = 0.36;
const LEVEL = unit(v(0, 1, -SLOPE));
/** A place over (x, z) so far beneath that plane. */
const sloping = (x: number, z: number, below: number) => v(x, -2.35 + SLOPE * z - below, z);

const start = home({ color: "yellow", out: v(-0.55, 0.23, 0.82), down: scale(LEVEL, -1), leaves: "right" });

const seesawAt: Station = { at: sloping(2.7, -4.5, 0.75), heading: v(-1, -0.04, 0), up: LEVEL, width: 1.7, rim: 0.5, lips: [0.5, 0.5] };
const down: Section = {
  name: "right side",
  color: "yellow",
  steps: 5,
  stations: track(
    [
      start.end,
      { at: sloping(1.6, 5.1, 0.12) },
      { at: sloping(4.9, 4.1, 0.26) },
      { at: sloping(6.7, 0.9, 0.42) },
      { at: sloping(5.6, -2.8, 0.58) },
      seesawAt,
    ].map((place) => ({ up: LEVEL, ...place })),
    lane,
  ),
  mouldings: [
    // A piece of plate within the bend, cut through.
    plate({ at: sloping(0, 0, 0.42), heading: v(0, 0, -1), up: LEVEL }, "yellow", [...arc(0, 0, 5.75, -16, 40), ...arc(0, 0, 4.1, 40, -16)], [slot(0, 0, 4.95, 0.95, -8, 8), slot(0, 0, 4.95, 0.95, 18, 32)]),
    peg(sloping(5.35, 4.75, 0.46), "yellow", LEVEL, 0.8, 0.26),
    peg(sloping(7.35, 0.95, 0.6), "yellow", LEVEL, 0.8, 0.26),
  ],
};

const low = moulded(seesaw(seesawAt), { colors: { marigold: "orange", "off-white": "purple" } });
const stirrup = pegged(low.cradle, "purple", 0.9);

// ---- Up the left wall and under the top ----

/** The carrier is laid back a little along the curve of the shell. */
const carrierAt: Station = { at: v(-4.7, 6.2, 1.8), heading: v(0.93, 0.37, 0.22), up: v(0.37, -0.93, 0), width: 1.6, rim: 0.5, lips: [0.5, 0.5] };
const climbing = track(
    [
      low.end,
      along(-0.68, -0.52, -0.46, 8.1),
      along(-0.93, -0.16, -0.2),
      along(-0.96, 0.2, 0.06),
      along(-0.86, 0.5, 0.18),
      carrierAt,
    ],
    strap,
  );
const swing = swingDoor(climbing[3]!, { portal: "purple", door: "orange" });
const climb: Section = {
  name: "left strap",
  color: "lime",
  steps: 6,
  stations: climbing,
  flaps: [swing.door],
  mouldings: [
    stirrup,
    swing.portal,
    hoop(climbing[1]!, "purple"),
    ...[climbing[2]!, carrierAt].map((on) => pegged(on, "lime")),
    ...riveted(climbing[0]!, 0.5),
    ...riveted(climbing.at(-1)!, -0.5),
  ],
};
const high = moulded(swingingCarrier(carrierAt, { colors: { track: "lime", cradle: "orange" }, lip: 0.16 }), { colors: { "off-white": "purple" } });

// ---- Down the right wall into the turnstile ----

const dishOut = unit(v(0.93, 0.12, 0.34));
const dish = turnstile({
  at: scale(dishOut, 8.0),
  up: scale(dishOut, -1),
  enters: v(0.2, -0.85, -0.5),
  leaves: v(0, 0.12, -1),
  colors: { dish: "purple", arms: "yellow" },
});
const bend = along(0.67, 0.6, 0.47, 7.95);
const fall: Section = {
  name: "right wall",
  color: "orange",
  steps: 2,
  stations: track([high.end, bend, dish.entry], strap),
  mouldings: [
    ...riveted(high.end, 0.45),
    // The turnstile's block, which holds it to the shell.
    plate({ at: scale(dishOut, 8.17), heading: UP, up: scale(dishOut, -1) }, "lime", [[-1.3, -0.8], [-0.8, -1.3], [0.8, -1.3], [1.3, -0.8], [1.3, 0.8], [0.8, 1.3], [-0.8, 1.3], [-1.3, 0.8]], [], 0.5),
    peg(scale(dishOut, 8.4), "lime", UP, 1.4, 1),
    ...[[1, 0.95], [-1, 0.95], [1, -0.95], [-1, -0.95]].map(([x, y]) => {
      const { place } = frame({ at: scale(dishOut, 8.67), heading: UP, up: dishOut });
      return rivet(place(y!, 0, x!), dishOut, 0.2);
    }),
  ],
};

// ---- The thin rail around the back ----

const thin: Shape = { width: 0.42, lips: [0.2, 0.2] };
const WHEEL_AT = v(0, 0.2, -0.3);
/** Which way the wheel lets the marble out. */
const forth = unit(v(0.77, 0, 0.64));
const wheel = paddleWheel({ at: WHEEL_AT, heading: forth, up: UP, colors: { casing: "yellow", wheel: "purple", blades: "orange", arms: "lime" } });
/** A place in the upright plane through the wheel, so far back from its axle and so high. */
const behind = (far: number, y: number) => add(v(WHEEL_AT.x, y, WHEEL_AT.z), scale(forth, -far));

const railWay = track(
  [
    dish.exit,
    { ...along(0.92, 0.19, -0.3, 8.1), width: 0.9, lips: [0.22, 0.22] },
    { ...along(0.73, 0.4, -0.56, 8.2), ...thin },
    { ...along(0.43, 0.6, -0.68, 8.2), ...thin },
    { ...along(0.12, 0.71, -0.69, 8.2), ...thin },
    { ...along(-0.14, 0.75, -0.65, 8.2), width: 0.9, lips: [0.22, 0.22] },
  ],
  lane,
);
const rail: Section = { name: "thin rail", color: "purple", steps: 4, stations: railWay, mouldings: [pegged(railWay[3]!, "yellow", 0.7)] };
const sinking = track(
    [
      railWay.at(-1)!,
      { ...along(-0.42, 0.74, -0.53, 8.1), heading: v(-0.75, -0.6, 0.12), width: 1.5, lips: [0.45, 0.45] },
      { at: behind(6.25, 4.6), heading: v(0, -1, 0), up: forth },
      { at: behind(5.55, 1.85), heading: add(scale(forth, 1), v(0, -1, 0)), up: add(forth, UP) },
      { at: behind(3.9, 0.85), heading: add(forth, v(0, -0.12, 0)) },
      { at: wheel.mouth, heading: add(forth, v(0, -0.08, 0)) },
    ],
    strap,
  );
const back: Section = {
  name: "back strap",
  color: "lime",
  steps: 4,
  stations: sinking,
  mouldings: [
    ...[pegged(sinking[1]!, "lime")],
    ...riveted(sinking[0]!, 0.5),
    hoop(sinking[2]!, "purple"),
    // Cheeks that hold the wheel's casing to it.
    ...[1, -1].map((sign) => {
      const { place, right } = frame({ at: WHEEL_AT, heading: forth, up: UP });
      return plate({ at: place(0, 0, sign * 1.08), heading: UP, up: scale(right, sign) }, "lime", ([[-3.6, 0.35], [-3.4, 1.1], [-2.75, 1.1], [-2.2, 0.2], [-2.3, -1], [-2.7, -1.1]] as const).map(([x, y]): Flat => [sign * x, y]), [], 0.2);
    }),
  ],
};

// ---- Through the trapdoor and around to the bottom ----

const doorAt: Station = { at: v(0.7, -2.85, 4.0), heading: v(-1, -0.04, 0), up: v(-0.04, 1, 0), width: 1.5, rim: 0, lips: [0.5, 0.5] };
const door = trapdoor(doorAt, { box: "lime", door: "orange" });
const around: Section = {
  name: "wheel lane",
  color: "yellow",
  steps: 2,
  stations: track([wheel.end, { at: v(2.75, -2.55, 2.35), heading: v(0.25, -0.05, 1) }, { at: v(2.1, -2.75, 3.75), heading: v(-0.8, -0.05, 0.4) }, doorAt], lane),
};
const winding = track(
    [
      door.end,
      { at: frame(doorAt).place(2.6, -1.86), heading: v(-1, -0.08, 0), lips: [0.95, 0.6] },
      { at: v(-3.95, -5.0, 3.0), heading: v(-0.7, -0.1, -0.7) },
      { at: v(-4.6, -5.2, 1.4), heading: v(0, -0.1, -1) },
      { at: v(-3.8, -5.45, -0.45), heading: v(0.7, -0.1, -0.7) },
      { at: v(-1.9, -5.7, -1.2), heading: v(1, -0.1, 0) },
      { at: v(0, -5.95, -0.4), heading: v(0.7, -0.1, 0.7) },
      { at: v(0.75, -6.15, 1.5), heading: v(0, -0.1, 1) },
      { at: v(0.2, -6.3, 3.05), heading: v(-0.7, -0.1, 0.7) },
      { at: v(-0.75, -6.45, 3.45), heading: v(-1, -0.1, 0) },
    ],
    { width: 1.5, lips: [1, 0.5] },
  );
/** The block that it stands on, broad and deep, with a hole through it. */
const blockOut = unit(add(winding[7]!.at, v(0.1, 0, -0.35)));
const blockTop = length(winding[7]!.at) + 0.2;
const blockFront = unit(subtract(v(0, 0, 1), scale(blockOut, blockOut.z)));
const blockPlane: Plane = { at: scale(blockFront, 0.5), heading: blockOut, up: blockFront };
const block = plate(
  blockPlane,
  "lime",
  [[-0.95, blockTop], [0.95, blockTop], [0.95, 8.1], [1.5, 8.5], [1.5, 9.78], [0.75, 9.86], [0, 9.89], [-0.75, 9.86], [-1.5, 9.78], [-1.5, 8.5], [-0.95, 8.1]],
  [circle(0, 8.0, 0.42)],
  1,
);
const blockRivets = [-1.05, 1.05].map((aside) => rivet(onPlane(blockPlane, [aside, 9.1]), blockFront, 0.22));
const corkscrew: Section = {
  name: "corkscrew",
  color: "orange",
  steps: 5,
  stations: winding,
  mouldings: [...door.box, block, ...blockRivets, pegged(winding[3]!, "orange", 1), hoop(winding[4]!, "purple", 1.05)],
};
const CUP = { radius: 1.05, wall: 0.16, deep: 0.95 };
const cupAt = v(-1.95, -7.6, 3.45);
const cup: Section = {
  name: "finish cup",
  color: "purple",
  steps: 1,
  finish: true,
  stations: track([-0.7, 0.7].map((far) => ({ at: add(cupAt, v(-far, 0, 0)), heading: v(-1, 0, 0) })), { width: 1.4, lips: [0, 0] }),
  mouldings: [
    plate({ at: add(cupAt, v(0, -0.02, 0)), heading: v(-1, 0, 0), up: UP }, "purple", circle(0, 0, CUP.radius + 0.1), [], 0.32),
    peg(add(cupAt, v(0, -0.2, 0)), "purple", UP, 1),
    // Stands up behind it, for a marble that comes in fast.
    fence({ at: cupAt, heading: v(0, 0, -1), up: UP }, "purple", arc(0, 0, CUP.radius + CUP.wall / 2, 95, 265), 2.1, CUP.wall),
    tube(add(cupAt, v(0, -0.36, 0)), UP, "purple", CUP.radius, CUP.radius + CUP.wall, CUP.deep + 0.36),
  ],
};

(globalThis as any).process?.env?.ENDS && console.log(JSON.stringify({home:start.end, low:low.end, high:high.end, exit:dish.exit, entry:dish.entry, wheel:wheel.end, door:door.end}, (_, n) => typeof n === "number" ? +n.toFixed(2) : n, 0).replaceAll("},\"", "},\n\""));
export const ball: Track = {
  start: restingOn(start.hollow),
  opening: conjugate(fromUpTo(LEVEL)),
  ring: "purple",
  sections: [
    ...start.sections,
    down,
    ...low.sections,
    climb,
    ...high.sections,
    fall,
    ...dish.sections,
    rail,
    back,
    ...wheel.sections,
    around,
    ...door.sections,
    corkscrew,
    cup,
  ],
};
