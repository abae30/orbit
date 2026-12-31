import { SHELL_RADIUS } from "../../dimensions";
import { type Vec3, add, conjugate, dot, fromUpTo, length, scale, subtract, unit } from "../../simulation/vector";
import { type Edges, type Section, type Station, type Track, type TrackColor, restingOn } from "../index";
import { seesaw } from "../mainstays";
import { home, moulded } from "../moulded";
import { type Moulding, arc, circle, fence, plate, rivet, tube } from "../mouldings";
import { type Place, from, lane, steps, v } from "./ball-1-lanes";
import { athwart, cogwheel, crane, drawbridge, drum, frame, pendulum, signal } from "./ball-6-machines";

/**
 * The clockwork. Seven moving parts, joined by lanes that go around all six sides of the shell,
 * so that each in turn is the floor. From home low in front, around the bottom by a pendulum, a
 * seesaw and a row of cog teeth to the cogwheel in the middle, which carries the marble up as the
 * ball is turned over. Upside down, a crane lets it down to the top, where a thin rail, a
 * drawbridge and a drum lead around to the second home. From there around the mainspring on the
 * left and through its middle, along the back by the signal and the rods, along the right over
 * a hump and a beam, and down the stairs in front.
 */
export const name = "The clockwork";

const UP = v(0, 1, 0);
const DOWN = v(0, -1, 0);
const usual = { width: 1.5, lips: [0.45, 0.45] as Edges };

/** A place with its floor facing one way. */
const facing = (up: Vec3) => (x: number, y: number, z: number, rest: Partial<Place> = {}): Place => ({ at: v(x, y, z), up, ...rest });
const onBottom = facing(UP);
const onTop = facing(DOWN);
const onLeft = facing(v(1, 0, 0));
const onBack = facing(v(0, 0, 1));
const onRight = facing(v(-1, 0, 0));
const onFront = facing(v(0, 0, -1));

/** From one side of the shell on to the next: a quarter turn up the way the floor faces, after the place given. */
function bend(at: Vec3, heading: Vec3, up: Vec3, radius: number, rest: Partial<Place> = {}): Place[] {
  const [ahead, above] = [unit(heading), unit(up)];
  return [0, 30, 60, 90].map((degrees) => {
    const [s, c] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
    return {
      at: add(at, add(scale(ahead, radius * s), scale(above, radius * (1 - c)))),
      heading: add(scale(ahead, c), scale(above, s)),
      up: add(scale(above, c), scale(ahead, -s)),
      lips: [0.6, 0.6],
      ...rest,
    };
  });
}
const last = (stations: readonly Station[]) => stations.at(-1)!;

// ---- What holds it together ----

const RIM = SHELL_RADIUS - 0.02;
/** A square peg from the back of some track straight out to the shell. */
function pegged(on: Station, color: TrackColor, wide = 0.75): Moulding {
  const { place, above, right, ahead } = frame(on);
  const root = place(0, -0.2);
  const out = unit(root);
  const up = unit(subtract(ahead, scale(out, dot(ahead, out))));
  const half = wide / 2;
  // Where it leaves aslant, it starts lower, so that no corner of it comes up through the floor.
  const rises = half * Math.abs(dot(out, right)) + 0.25 * Math.abs(dot(out, ahead)) - 0.1;
  const start = length(root) + Math.max(0, rises / Math.max(0.3, -dot(out, above)));
  return plate({ at: scale(up, 0.25), heading: out, up }, color, [[-half, start], [half, start], [half, RIM - 0.25], [half - 0.12, RIM], [0.12 - half, RIM], [-half, RIM - 0.25]], [], 0.5);
}
const riveted = (on: Station, back = 0): Moulding[] => {
  const { place, above } = frame(on);
  return [0.42, -0.42].map((aside) => rivet(place(back, -0.3, aside), scale(above, -1), 0.2));
};

// ---- Home, and around the bottom ----

const start = home({ color: "purple", out: v(0, -0.342, 0.94), down: DOWN, leaves: "right", level: 70 });

const toSeesaw: Section = {
  name: "right arc",
  color: "yellow",
  steps: 4,
  stations: lane(
    [
      from(start.end),
      onBottom(3.6, -4.85, 3.4, { heading: v(0.9, 0, -0.45) }),
      onBottom(5.3, -4.95, 1.7, { heading: v(0.15, 0, -1), lips: [0.6, 0.6] }),
      onBottom(5.45, -5, -0.3, { heading: v(0, 0, -1), lips: [0.45, 0.45] }),
      onBottom(5.45, -5, -2.4, { heading: v(-0.1, 0, -1), lips: [0.6, 0.6] }),
      onBottom(4.7, -5, -4.35, { heading: v(-0.75, 0, -0.65) }),
      onBottom(2.75, -5, -4.9, { heading: v(-1, 0, 0), width: 1.7, lips: [0.5, 0.5] }),
    ],
    usual,
  ),
};
const swinging = pendulum(toSeesaw.stations[3]!, { frame: "orange", bob: "purple", rod: "lime" });
toSeesaw.mouldings = swinging.mouldings;

const rocker = moulded(seesaw({ ...last(toSeesaw.stations), rim: 0.5 }), { colors: { marigold: "orange", "off-white": "purple" } });

/** Into the cogwheel, and out of it the other way. */
const INTO = unit(v(0.77, 0, -0.64));
const AXLE = v(0.15, -2.5, -0.1);
const wheel = cogwheel(AXLE, INTO, UP, 3, { loop: "lime", cog: "orange", hub: "purple", arms: "yellow" });
const before = (far: number, rest: Partial<Place> = {}): Place => ({ at: add(wheel.entry.at, scale(INTO, -far)), heading: INTO, ...rest });

const toWheel: Section = {
  name: "left arc",
  color: "yellow",
  steps: 4,
  stations: lane(
    [
      from(rocker.end),
      onBottom(-4.25, -5.45, -4.4, { heading: v(-0.8, 0, 0.6), width: 1.6 }),
      onBottom(-5.2, -5.45, -2.4, { heading: v(-0.15, 0, 1), width: 2, lips: [0.6, 0.6] }),
      onBottom(-5.3, -5.45, 0.9, { heading: v(0, 0, 1), width: 2, lips: [0.6, 0.6] }),
      onBottom(-4.9, -5.4, 2.9, { heading: v(0.5, 0, 0.85), width: 1.5, lips: [0.7, 0.45] }),
      onBottom(-3.7, -5.38, 3.45, { heading: v(1, 0, -0.1), lips: [0.7, 0.45] }),
      before(1.9),
      from(wheel.entry),
    ],
    usual,
  ),
};
/** How far beyond the first straight place the points of the teeth are, on the left and on the right by turns. */
export const COGS = [0, 1.65, 3.3];
{
  // Cog teeth from both walls by turns.
  const [a, b] = [toWheel.stations[2]!, toWheel.stations[3]!];
  const seat = { at: a.at, heading: subtract(b.at, a.at), up: UP };
  toWheel.mouldings = COGS.map((far, i) => {
    const s = i % 2 ? 1 : -1;
    return plate({ ...seat, at: add(seat.at, scale(UP, 0.72)) }, "purple", [[s * 1.02, far - 0.55], [s * 0.18, far - 0.14], [s * 0.12, far], [s * 0.18, far + 0.14], [s * 1.02, far + 0.55]], [], 0.8);
  });
}

// ---- Upside down: the crane and the top ----

const across = lane([from(wheel.end), { at: add(wheel.end.at, add(scale(INTO, -2.2), v(0, 0.05, 0))), up: DOWN, heading: scale(INTO, -1), lips: [0.6, 0.6] }], usual);
export const lift = crane(last(across), "right", { cup: "purple", arm: "orange", weight: "lime" });
const mid: Section = { name: "ceiling", color: "yellow", steps: 1, stations: across };

/** Beneath the crane's cup when that is down. */
const under = (far: number, y: number, rest: Partial<Place> = {}): Place => ({ at: add(v(lift.down.x, y, lift.down.z), scale(lift.leaves, far)), up: DOWN, heading: lift.leaves, ...rest });
const TOP = 6.2;
const catching: Section = {
  name: "crane's landing",
  color: "lime",
  steps: 1,
  stations: lane([under(-0.35, 5.68, { width: 1.9, lips: [0.6, 0.6] }), under(1.4, 5.78, { width: 1.7, lips: [0.8, 0.8] }), onTop(-4.72, 6.02, -0.9, { heading: v(-0.1, 0.05, -1) })], usual),
};
catching.mouldings = [athwart(catching.stations[0]!, -0.05, "lime", [[-1.1, -0.3], [1.1, -0.3], [1.1, 0.7], [0.95, 0.85], [-0.95, 0.85], [-1.1, 0.7]], 0.16)];

const RAIL = { width: 0.42, lips: [0.2, 0.2] as Edges };
const rail: Section = {
  name: "thin rail",
  color: "purple",
  steps: 2,
  stations: lane(
    [
      from(last(catching.stations)),
      onTop(-4.72, TOP - 0.04, -1.6, { width: 1, lips: [0.12, 0.12] }),
      onTop(-4.3, TOP, -2.95, { ...RAIL, lips: [0.12, 0.12] }),
      onTop(-3.75, TOP, -3.7, RAIL),
      onTop(-3.0, TOP, -4.35, { ...RAIL, lips: [0.12, 0.12] }),
      onTop(-2.2, TOP, -4.66, { width: 0.95, lips: [0.12, 0.12] }),
      onTop(-1.55, TOP, -4.75, { heading: v(1, 0, 0) }),
    ],
    usual,
  ),
};
const bridge = drawbridge(last(rail.stations), { bridge: "orange", weight: "purple", frame: "lime" });

const drumAt = v(3.85, TOP + 0.05, -3.15);
const doors = drum(drumAt, DOWN, v(0.82, 0, 0.55), v(-0.4, 0, 0.92), { dish: "purple", drum: "yellow", hand: "orange" });
const toDrum: Section = { name: "way to the drum", color: "lime", steps: 1, stations: lane([from(bridge.end), from(doors.entry)], usual) };

/** The dial right under the top: a cup in the middle, and a ring around it that goes three quarters of the way around. */
const DIAL = { y: 7.95, cup: 1.45, ring: 2.27, width: 1.2 };
const dialAt = v(0.1, DIAL.y, 0.3);
/** Around the dial, in degrees from the right by way of the front. */
const onDial = (degrees: number, radius: number, y = DIAL.y, rest: Partial<Place> = {}): Place => {
  const [s, c] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return onTop(dialAt.x + radius * c, y, dialAt.z + radius * s, { heading: v(-s, 0, c), ...rest });
};
const overDial: Section = {
  name: "over the dial",
  color: "lime",
  steps: 1,
  stations: lane([from(doors.exit), onTop(2.3, TOP + 0.05, -0.55, { heading: v(-0.95, 0, 0.3), lips: [0.6, 0.6] }), onTop(1.0, TOP + 0.05, -0.2, { heading: v(-0.95, 0, 0.3), lips: [0.6, 0.6] })], usual),
};
const dialCup: Section = {
  name: "dial",
  color: "orange",
  steps: 1,
  stations: [{ at: dialAt, heading: v(Math.cos(1.5), 0, Math.sin(1.5)), up: DOWN, width: 1.5, rim: 0, lips: [0, 0] }],
  form: { kind: "dish", radius: DIAL.cup, wall: 0.7, gaps: [{ at: 0, wide: 60 }] },
};
const DIAL_FROM = 62;
const [TEETH, TOOTH] = [7, 34];
const dialRing: Section = {
  name: "dial's ring",
  color: "yellow",
  steps: 4,
  stations: lane(
    [
      onDial(DIAL_FROM, DIAL.ring, DIAL.y + 0.05, { lips: [0, 0.7] }),
      onDial(DIAL_FROM + 32, DIAL.ring, DIAL.y + 0.05, { lips: [0, 0.7] }),
      // Each tooth rises gently and drops off short.
      ...Array.from({ length: TEETH }, (_, i) => 112 + i * TOOTH).flatMap((degrees) => [
        onDial(degrees, DIAL.ring, DIAL.y + 0.05),
        onDial(degrees + TOOTH * 0.4, DIAL.ring, DIAL.y - 0.04),
        onDial(degrees + TOOTH * 0.72, DIAL.ring, DIAL.y - 0.13),
        onDial(degrees + TOOTH * 0.88, DIAL.ring, DIAL.y - 0.01),
      ]),
      onDial(360, DIAL.ring, DIAL.y + 0.03),
      onTop(3.5, 7.5, 1.5, { heading: v(0.45, -0.3, 1), lips: [0.5, 0.6] }),
      onTop(4.1, 7.0, 2.9, { heading: v(-0.1, -0.33, 1), lips: [0.5, 0.7], width: 1.4 }),
      onTop(3.3, 6.6, 4.35, { heading: v(-0.9, -0.12, 0.45), lips: [0.5, 0.7] }),
    ],
    { width: DIAL.width, lips: [0.5, 0.45] },
  ),
};
{
  // It is closed at its beginning.
  const first = dialRing.stations[0]!;
  dialRing.mouldings = [athwart(first, -0.02, "yellow", [[-0.72, -0.3], [0.72, -0.3], [0.72, 0.7], [-0.72, 0.7]], 0.15)];
}
export const BAFFLES = [[1.3, 1], [-0.2, -1]] as const;
const topBend = bend(v(-2.3, TOP + 0.1, 5.1), v(-1, 0, 0), DOWN, 1.75);
const toHome: Section = {
  name: "top front",
  color: "orange",
  steps: 3,
  stations: lane(
    [
      from(last(dialRing.stations)),
      onTop(1.4, TOP + 0.25, 4.85, { heading: v(-1, 0, 0.1), width: 2 }),
      onTop(-0.6, TOP + 0.12, 5.05, { heading: v(-1, 0, 0), width: 2 }),
      ...topBend,
      onLeft(-4.0, 2.4, 6.0, { heading: v(0, -1, 0.35), lips: [0.7, 0.7] }),
      onLeft(-4.0, 0.95, 6.55, { heading: v(0, -1, 0.3), lips: [0.7, 0.7] }),
    ],
    usual,
  ),
};

// ---- The second home, and the mainspring on the left ----

const again = home({ color: "purple", out: v(-0.342, 0, 0.94), down: v(-1, 0, 0), leaves: "left", level: 70 });
const second: Section = {
  ...again.sections[0]!,
  name: "second home",
  stations: again.sections[0]!.stations.map((station, i) => (i >= 2 ? { ...station, lips: [0.6, 0.9] as const } : station)),
};
const SPRING = { x: -5.25, from: -50, first: 3.05, pitch: 1.57, width: 1.25, turns: 410 / 360 };
/** Around the spring's middle: 0 is towards the top, and it winds to the back first. */
const coil = (gone: number, rest: Partial<Place> = {}): Place => {
  const angle = ((SPRING.from + gone) * Math.PI) / 180;
  const radius = SPRING.first - (SPRING.pitch * gone) / 360;
  return onLeft(SPRING.x, radius * Math.cos(angle), -radius * Math.sin(angle), { heading: v(0, -Math.sin(angle), -Math.cos(angle)), ...rest });
};
const spring: Section = {
  name: "mainspring",
  color: "yellow",
  steps: 7,
  stations: lane([from(again.end), ...steps(8, SPRING.turns * 360, 14).map((gone) => coil(gone, gone < 20 ? { lips: [0.5, 0.5] } : {}))], { width: SPRING.width, lips: [0.5, 0.5] }),
};
const eye = last(spring.stations);
const LOW = SPRING.x - 1.65;
const leftBend = bend(v(LOW, 1.25, -3.35), v(0, 0, -1), v(1, 0, 0), 3, { lips: [0.9, 0.9] });
const through: Section = {
  name: "behind the spring",
  color: "orange",
  steps: 2,
  stations: lane([onLeft(LOW, eye.at.y, 0.45, { lips: [0.95, 0.95], heading: v(0, 0, -1), width: 1.7 }), onLeft(LOW, eye.at.y, -1.2, { heading: v(0, 0, -1), lips: [0.95, 0.95] }), ...leftBend, onBack(-3.45, 1.25, -6.35, { heading: v(1, 0, 0), width: 1.8, lips: [1, 0.8] })], usual),
};

{
  // Where the marble drops on to it, its end is closed.
  through.mouldings = [athwart(through.stations[0]!, -0.04, "orange", [[-1, -0.3], [1, -0.3], [1, 0.85], [0.85, 1], [-0.85, 1], [-1, 0.85]], 0.16)];
}

// ---- Along the back ----

const BACK = -6.35;
const RODS = [v(-0.1, 1.42, BACK), v(2.55, 3.3, BACK)] as const;
const ALONG = unit(subtract(RODS[1], RODS[0]));
const signalled: Section = {
  name: "signal",
  color: "lime",
  steps: 2,
  stations: lane([from(last(through.stations)), onBack(-2.35, 1.25, BACK, { heading: v(1, 0, 0) }), onBack(-1.2, 1.27, BACK, { heading: v(1, 0.1, 0), width: 1.55 }), onBack(-0.1, 1.42, BACK - 0.02, { width: 1.12, lips: [0.6, 0.6], heading: ALONG })], { width: 1.8, lips: [1.1, 0.9] }),
};
const semaphore = signal(signalled.stations[1]!, { arm: "purple", weight: "orange", post: "yellow" });
signalled.mouldings = semaphore.mouldings;

const rods: Section = {
  name: "twin rods",
  color: "purple",
  steps: 2,
  // Their ends reach into the lanes and down into their floors.
  stations: lane([[-0.4, 0.14], [0.05, 0], [1.6, 0], [3.2, 0], [3.85, 0.13]].map(([far, deep]): Place => ({ at: add(add(RODS[0], scale(ALONG, far!)), v(0, 0, -deep!)), up: v(0, 0, 1), heading: ALONG })), usual),
  form: { kind: "rods", apart: 0.78, radius: 0.15 },
  tucked: true,
};
const backBend = bend(v(4.45, 2.85, BACK - 0.05), v(1, -0.32, 0), v(0, 0, 1), 1.85);

// ---- Along the right, over the hump and the beam ----

const FAR = 6.3;
const offRods: Section = {
  name: "back corner",
  color: "yellow",
  steps: 1,
  stations: lane([{ at: add(RODS[1], v(0, 0, -0.05)), up: v(0, 0, 1), heading: ALONG }, ...backBend], usual),
};
/** The hump goes slantwise up the wall, and the beam down again. */
const slant = (a: Place, b: Place, high: number, count: number, rest: Partial<Place> = {}): Place[] =>
  steps(0, 1, count).map((t) => ({ at: add(add(a.at, scale(subtract(b.at, a.at), t)), v(-high * Math.sin(t * Math.PI) ** 2, 0, 0)), up: v(-1, 0, 0), ...rest }));
const hump: Section = {
  name: "hump",
  color: "orange",
  steps: 2,
  stations: lane([from(last(offRods.stations)), ...slant(onRight(FAR, 2.15, -3.6), onRight(FAR, 4.75, -0.65), 0.3, 8, { width: 1.3, lips: [0.5, 0.5] }), onRight(FAR - 0.05, 4.9, 0.45, { heading: v(0, -0.6, 0.8), lips: [0.9, 0.6] })], usual),
};
const beam: Section = {
  name: "beam",
  color: "purple",
  steps: 2,
  stations: lane([from(last(hump.stations)), onRight(FAR, 4, 1.05, { width: 1.2, lips: [0.4, 0.4] }), onRight(FAR, 3.2, 1.42, { width: 1.1, lips: [0, 0] }), onRight(FAR, 0.9, 2.2, { width: 1.1, lips: [0, 0] }), onRight(FAR, 0, 2.6, { heading: v(0, -0.85, 0.4), lips: [0.5, 0.6] })], usual),
};
/** Around the corner it still climbs a little, ever less, on a floor that stands upright. */
const frontBend = bend(v(FAR, 0, 4.45), v(0, 0, 1), v(-1, 0, 0), 1.85).map((place, i): Place => ({
  ...place,
  at: add(place.at, v(0, [0.55, 1.05, 1.4, 1.52][i]!, 0)),
  heading: add(place.heading!, v(0, [0.6, 0.45, 0.2, 0.04][i]!, 0)),
}));
const corner: Section = { name: "front corner", color: "lime", steps: 2, stations: lane([from(last(beam.stations)), onRight(FAR, -0.75, 3.3, { heading: v(0, 0, 1), lips: [0.5, 0.7] }), ...frontBend, onFront(3.6, 1.55, 6.3, { heading: v(-1, 0, 0), lips: [0.6, 0.6], width: 1.6 })], usual) };

// ---- Down the stairs in front ----

const TREAD = { long: 1.65, drop: 0.36, lap: 0.35 };
const stairs: Section[] = [0, 1, 2].map((i) => ({
  name: `stair ${i + 1}`,
  color: i % 2 ? "yellow" : "orange",
  steps: 1,
  stations: lane(
    [3.7 - i * TREAD.long + (i ? TREAD.lap : 0), 3.7 - (i + 1) * TREAD.long].map((x) => onFront(x, 1.55 + 0.05 * i, 6.3 + (i + 1) * TREAD.drop, { heading: v(-1, 0, 0) })),
    { width: 1.7, lips: [0.6, 0.6] },
  ),
}));

// ---- Down past the first home and beneath the bottom, among the pegs ----

const lowest = last(stairs.at(-1)!.stations);
/** A place on the shell's inside, facing the middle. */
const inside = (x: number, y: number, z: number, rest: Partial<Place> = {}): Place => {
  const out = unit(v(x, y, z));
  return { at: scale(out, 8.5), up: scale(out, -1), ...rest };
};
const strap: Section = {
  name: "strap beneath",
  color: "lime",
  steps: 5,
  stations: lane(
    [
      { ...from(lowest), at: add(lowest.at, v(0.25, 0, 0.3)), lips: [0.7, 0.9] },
      { at: v(-1.75, 1.3, 7.75), up: v(0.1, 0, -1), heading: v(-0.75, -0.75, 0), lips: [0.5, 0.9] },
      inside(-2.45, 0.1, 8, { heading: v(-0.1, -1, 0), lips: [0.5, 0.7] }),
      inside(-2.75, -2.4, 7.6),
      inside(-2.9, -4.9, 6.2),
      inside(-2.4, -7, 4, { width: 1.8 }),
      inside(-1.2, -8.3, 1.6, { width: 2.1 }),
      inside(0.2, -8.5, -0.7, { width: 2.1 }),
      inside(1.3, -8.1, -2.4, { width: 1.6 }),
    ],
    { width: 1.5, lips: [0.5, 0.5] },
  ),
};
/** The pegs: by which station of the strap, how far to its right and how far on. */
export const PEGS = [[5, 0.4, 0.1], [5, -0.42, 1.5], [6, 0.46, 0.1], [6, -0.46, 1.4], [7, 0.46, 0.1]] as const;
{
  strap.mouldings = PEGS.map(([i, aside, far]) => {
    const { place, above } = frame(strap.stations[i]!);
    return tube(place(far, -0.12, aside), above, "purple", 0.05, 0.18, 1, 20);
  });
}
const CUP = { radius: 1.05, wall: 0.16 };
const cup = { ...last(strap.stations) };
const cupSeat = { at: add(cup.at, add(scale(cup.heading, 1.15), scale(cup.up, -0.4))), heading: cup.heading, up: cup.up };
const finish: Section = {
  name: "finish cup",
  color: "purple",
  steps: 1,
  finish: true,
  stations: lane([-0.75, 0.75].map((far) => ({ at: add(cupSeat.at, scale(cupSeat.heading, far)), up: cupSeat.up, heading: cupSeat.heading })), { width: 1.45, lips: [0, 0] }),
  mouldings: [
    plate({ ...cupSeat, at: add(cupSeat.at, scale(cupSeat.up, -0.02)) }, "purple", circle(0, 0, CUP.radius + 0.1), [], 0.3),
    tube(add(cupSeat.at, scale(cupSeat.up, -0.3)), cupSeat.up, "purple", CUP.radius, CUP.radius + CUP.wall, 0.7),
    fence(cupSeat, "purple", arc(0, 0, CUP.radius + CUP.wall / 2, -20, 200), 1.3, CUP.wall),
  ],
};

const sections: Section[] = [
  ...start.sections,
  toSeesaw,
  swinging.section,
  ...rocker.sections,
  toWheel,
  ...wheel.sections,
  mid,
  lift.section,
  catching,
  rail,
  { ...bridge.section, mouldings: bridge.section.mouldings! },
  toDrum,
  ...doors.sections,
  overDial,
  dialCup,
  dialRing,
  toHome,
  second,
  spring,
  through,
  signalled,
  semaphore.section,
  rods,
  offRods,
  hump,
  beam,
  corner,
  ...stairs,
  strap,
  finish,
];
rail.mouldings = [...bridge.mouldings];
const more = (section: Section, ...parts: Moulding[]) => void (section.mouldings = [...(section.mouldings ?? []), ...parts]);
more(toSeesaw, pegged(toSeesaw.stations[2]!, "yellow"), pegged(toSeesaw.stations[5]!, "yellow"), pegged(rocker.cradle, "purple"));
more(toWheel, pegged(toWheel.stations[1]!, "yellow"), pegged(toWheel.stations[4]!, "yellow"));
more(catching, pegged(catching.stations[2]!, "lime"), ...lift.yoke);
more(toDrum, plate({ at: v(drumAt.x, drumAt.y + 0.46, drumAt.z), heading: v(1, 0, 0), up: UP }, "lime", circle(0, 0, 0.9), [], 0.3), pegged({ at: drumAt, heading: v(-1, 0, 1), up: DOWN, width: 1, rim: 0 }, "lime"));
more(overDial, tube(v(dialAt.x, DIAL.y + 0.1, dialAt.z), UP, "orange", 0.2, 0.62, 2.12, 32), ...[20, 140, 260].map((degrees) => {
  // Spokes beneath, from the cup to the ring around it.
  const out = v(Math.cos((degrees * Math.PI) / 180), 0, Math.sin((degrees * Math.PI) / 180));
  return plate({ at: v(dialAt.x, DIAL.y + 0.5, dialAt.z), heading: out, up: UP }, "orange", [[-0.28, 0.5], [0.28, 0.5], [0.2, 2.75], [-0.2, 2.75]], [], 0.32);
}));
more(toHome, pegged(toHome.stations[2]!, "orange"), ...BAFFLES.map(([x, side]) => fence({ at: v(x, TOP + 0.2, 4.95), heading: v(-1, 0, 0.05), up: DOWN }, "purple", [[side * 1.02, -0.4], [side * 0.12, 0.35]], 0.85, 0.18)));
more(spring, pegged(spring.stations[9]!, "yellow"));
more(signalled, pegged(signalled.stations[0]!, "lime"));
more(offRods, pegged(offRods.stations[3]!, "yellow"));
more(beam, pegged(beam.stations[0]!, "orange"), pegged(last(beam.stations), "purple"));
more(corner, pegged(last(corner.stations), "lime"));
more(strap, pegged(strap.stations[1]!, "lime"), pegged(strap.stations[4]!, "lime"), pegged(strap.stations[7]!, "lime"));
for (const it of [toSeesaw, toWheel]) it.mouldings = [...(it.mouldings ?? []), ...riveted(it.stations[0]!, 0.4)];

const stepOf = (section: Section) => 1 + sections.slice(0, sections.indexOf(section)).reduce((sum, { steps }) => sum + steps, 0);
const held = ({ up }: Station) => conjugate(fromUpTo(unit(up)));

export const ball: Track = {
  start: restingOn(start.hollow),
  opening: held(start.hollow),
  later: [{ step: stepOf(second), start: restingOn(again.hollow), opening: held(again.hollow) }],
  ring: "purple",
  sections,
};
