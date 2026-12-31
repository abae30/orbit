import { type Quat, type Vec3, add, cross, dot, fromRotationVector, multiply, scale, subtract, unit } from "../../simulation/vector";
import type { Flap, Section, Station, Track } from "../index";
import { home } from "../moulded";
import { type Flat, type Moulding, type Plane, arc, circle, fence, plate, rivet, tube } from "../mouldings";
import { turnedSolid } from "../shapes";
import { frame, swingDoor } from "./ball-4-machines";
import {
  DEGREE, type Knot, type Made, type Part, type Rest, UP, along, at, bar, course, curl, facingIn, facingOut, hoop, onSeam, seam, strut, towards, vec, wallOn,
} from "./ball-8-kit";

export const name = "The nest";

/** How far from the middle the floors on the outside of the nest are, and the hoops that they lie on. */
const NEST = 5.3;
const HOOPS = 5.02;
const DOWN = vec(0, -1, 0);

// ---- Home, in front, and all about the outside of the nest.

const HOME_UP = 10.9;
const start = home({ color: "purple", out: towards(HOME_UP, 270), down: DOWN, leaves: "left", level: 90 + HOME_UP });
const shelf = { ...at(0, -1.2, 6.75, UP, { width: 1.7, lips: [0.6, 0.6] }), heading: vec(0, 0, -1) };
const homeOne: Section = { ...start.sections[0]!, stations: [...start.sections[0]!.stations.slice(0, 3), ...course([{ name: "", color: "purple", steps: 0, knots: [shelf] }], start.sections[0]!.stations[2]! as Knot)[0]!.stations.slice(1)] };

const outside: Part[] = [
  {
    name: "pegs", color: "yellow", steps: 4, shape: { width: 2.5, lips: [0.5, 0.5] },
    knots: [...curl(shelf, 1.45, 90), ...[287, 295, 304, 313].map((t) => onSeam(t, NEST)), onSeam(322, NEST, { width: 1.4 })],
  },
  {
    name: "ledge", color: "orange", steps: 3, shape: { width: 1.4 },
    knots: [331, 340, 349, 358, 367].map((t, i) => onSeam(t, NEST, { lips: i % 2 ? [0.6, 0] : [0, 0.6] })),
  },
  {
    name: "fork", color: "lime", steps: 2,
    knots: [onSeam(375, NEST), onSeam(382, NEST, { width: 3 }), onSeam(396, NEST, { width: 3 }), onSeam(403, NEST)],
  },
  { name: "nest rods", color: "purple", steps: 2, knots: [], form: { kind: "rods", apart: 0.8, radius: 0.15 }, tucked: true },
  {
    name: "waves", color: "yellow", steps: 3, apart: true,
    knots: [onSeam(427, NEST), onSeam(434, NEST + 0.3), onSeam(441, NEST), onSeam(448, NEST + 0.3), onSeam(455, NEST), onSeam(462, NEST + 0.3), onSeam(469, NEST)],
  },
  {
    name: "gates", color: "orange", steps: 2, shape: { width: 2.7, lips: [0.5, 0.5] },
    knots: [onSeam(476, NEST), onSeam(485, NEST), onSeam(494, NEST), onSeam(501, NEST, { width: 1.4 })],
  },
  { name: "bare beam", color: "purple", steps: 1, shape: { width: 0.95, lips: [0, 0] }, knots: [507, 514, 520].map((t) => onSeam(t, NEST)) },
  {
    name: "chute", color: "lime", steps: 1, shape: { width: 1.5, lips: [0.65, 0.65] },
    knots: [onSeam(527, NEST), ...curl({ at: vec(-NEST, 1.25, 0), up: vec(-1, 0, 0), heading: DOWN }, 1.3, 55).reduce<Knot[]>((all, knot) => [...all, knot], [{ at: vec(-NEST, 1.25, 0), up: vec(-1, 0, 0), heading: DOWN }])],
  },
];

// ---- The second home, on the left, and in through the gate.

const SECOND_UP = 7.7;
const again = home({ color: "purple", out: towards(SECOND_UP, 180), down: DOWN, leaves: "left", level: 90 + SECOND_UP });
const GATE = -1.6;
const inner = { ...at(-6.4, GATE, 0, UP, { width: 1.8, lips: [0.8, 0.8] }), heading: vec(1, 0, 0) };
const homeTwo: Section = { ...again.sections[0]!, name: "second home", stations: [...again.sections[0]!.stations.slice(0, 3), ...course([{ name: "", color: "purple", steps: 0, knots: [inner] }], again.sections[0]!.stations[2]! as Knot)[0]!.stations.slice(1)] };

/** A snail inside the nest: the lane goes up and over inside itself, about a middle, in an upright plane. */
const SNAIL = { x: 0.2, y: 1.15, z: -1.45, from: 2.75, to: 1.05 };
const snailAt = (degrees: number, shape = {}): Knot => {
  const a = degrees * DEGREE;
  const radius = SNAIL.from + (SNAIL.to - SNAIL.from) * (degrees / 360);
  return at(SNAIL.x + radius * Math.sin(a), SNAIL.y - radius * Math.cos(a), SNAIL.z, vec(-Math.sin(a), Math.cos(a), 0), shape);
};
const FUNNEL = { at: vec(0, -1.3, 2.35), hole: 0.66, radius: 2, depth: 1 };
const CATCH = -3.1;
const inside: Part[] = [
  { name: "gate", color: "yellow", steps: 2, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [at(-5, GATE, 0), at(-3.7, GATE, -0.05), at(-2, GATE, -1)] },
  { name: "snail", color: "orange", steps: 5, shape: { width: 1.35, lips: [0.5, 0.5] }, knots: [0, 36, 72, 108, 144, 180, 216, 252, 288, 324, 352].map((a) => snailAt(a)) },
  { name: "way to the funnel", color: "yellow", steps: 1, shape: { width: 1.3, lips: [0.5, 0.5] }, knots: [at(1.15, 0.05, -0.75, UP), { ...at(1.35, -0.3, 1.15, vec(0, 1, 0.25)), heading: vec(0, -0.25, 1) }] },
  { name: "funnel", color: "purple", steps: 1, knots: [], form: { kind: "bowl", hole: FUNNEL.hole, radius: FUNNEL.radius, depth: FUNNEL.depth, turns: "right", length: 5 } },
  {
    name: "catch", color: "yellow", steps: 1, apart: true, shape: { width: 1.5, lips: [0.6, 0.6] },
    knots: [{ ...at(0, CATCH + 0.62, FUNNEL.at.z - 1.25, vec(0, 0.6, 0.8)), heading: vec(0, -0.8, 0.6) }, at(0, CATCH, FUNNEL.at.z, UP, { width: 1.8 }), { ...at(0, CATCH - 0.05, 3.25), heading: vec(0, 0, 1) }],
  },
];

// ---- Out by the hammock and around the shell.

const SHELL = 8.45;
const HAMMOCK = { from: 3.45, to: 5.45, y: CATCH - 0.13, hung: 1.3 };
const hammock: Part = {
  name: "hammock", color: "lime", steps: 1, apart: true, shape: { width: 1.4, lips: [0.5, 0.5] },
  knots: [at(0, HAMMOCK.y, HAMMOCK.from), at(0, HAMMOCK.y, HAMMOCK.to)],
};
/** A place on the way down around the left side, its floor level, by how far around and how high. */
const tread = (around: number, y: number, radius: number, shape: { width: number }): Knot & { heading: Vec3 } => {
  const out = towards(0, around);
  return { at: vec(radius * out.x, y, radius * out.z), up: unit(add(UP, scale(out, -0.12))), heading: vec(out.z, -0.03, -out.x), ...shape };
};
/** Each stair ends a little over the start of the next one down. */
const stairs = [0, 1, 2].map((i): Part => {
  const [from, wide, narrow] = [249 - 22 * i, { width: 1.75 }, { width: 1.4 }];
  const [y, radius] = [-3.98 - 0.42 * i, 6.35 - 0.1 * i];
  return { name: `stair ${i + 1}`, color: "orange", steps: 1, apart: true, shape: { lips: [0.6, 0.6] }, knots: [tread(from, y, radius, wide), tread(from - 11, y - 0.02, radius, i < 2 ? { width: 1.6 } : wide), tread(from - 24.5, y - 0.05, radius - 0.03, i < 2 ? narrow : wide)] };
});
const LANTERN = { up: -8, around: 317, radius: 1.15 };
const lanternOut = towards(LANTERN.up, LANTERN.around);
const HIGH = 7.3;
const outer: Part[] = [
  hammock,
  {
    name: "way out", color: "yellow", steps: 2, apart: true, shape: { width: 1.5, lips: [0.6, 0.6] },
    knots: [{ ...at(0, HAMMOCK.y - 0.1, 5.65), heading: vec(0, 0, 1) }, { ...at(-0.75, -3.4, 6.55), heading: vec(-0.75, -0.05, 0.4) }, { ...tread(252, -3.5, 6.4, { width: 1.4 }) }, tread(246, -3.53, 6.35, { width: 1.4 })],
  },
  ...stairs,
  {
    name: "thin rail", color: "purple", steps: 4, shape: { width: 0.5, lips: [0.15, 0.15] },
    knots: [facingIn(-39, 163, 8.1, { width: 1.5, lips: [0.6, 0.6] }), facingIn(-46, 146, SHELL, { width: 1.1, lips: [0.3, 0.3] }), facingIn(-51, 133, SHELL, { width: 0.6, lips: [0.16, 0.16] }), facingIn(-54, 116, SHELL), facingIn(-53, 98, SHELL, { width: 0.6, lips: [0.16, 0.16] }), facingIn(-50, 84, SHELL, { width: 1.1, lips: [0.3, 0.3] })],
  },
  {
    name: "switchbacks", color: "orange", steps: 4, shape: { width: 1.35, lips: [0.6, 0.6] },
    knots: [facingIn(-48, 73, SHELL), facingIn(-41, 63, SHELL), facingIn(-30, 59, SHELL), facingIn(-24, 50, SHELL), facingIn(-30, 41, SHELL), facingIn(-43, 38, SHELL), facingIn(-49, 28, SHELL), facingIn(-46, 16, SHELL)],
  },
  { name: "garden gates", color: "lime", steps: 3, shape: { width: 1.5, lips: [0.6, 0.6] }, knots: [facingIn(-43, 4, SHELL), facingIn(-39, -9, SHELL), facingIn(-35, -22, SHELL), facingIn(-30, -35, SHELL)] },
  { name: "lantern lane", color: "yellow", steps: 1, shape: { lips: [0.5, 0.5] }, knots: [facingIn(-23, -42, SHELL), facingIn(-15.5, -43, SHELL - 0.03)] },
  { name: "lantern", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: LANTERN.radius, wall: 0.5, gaps: [{ at: 180, wide: 66 }] } },
  { name: "lantern's other end", color: "purple", steps: 1, knots: [], form: { kind: "dish", radius: LANTERN.radius, wall: 0.5, gaps: [{ at: 0, wide: 66 }] } },
  { name: "lift", color: "lime", steps: 2, apart: true, knots: [facingOut(3.5, 317, 5.72), facingOut(12, 317, 6), facingOut(24, 318, 6.55), facingOut(36, 322, 7.1), facingOut(46, 330, HIGH)] },
  { name: "roundabout", color: "yellow", steps: 1, knots: [], form: { kind: "dish", radius: 2, wall: 0.6, gaps: [{ at: 0, wide: 40 }, { at: 180, wide: 40 }] } },
  {
    name: "wavy wall", color: "orange", steps: 3, apart: true,
    knots: [facingOut(63, 32, HIGH), facingOut(55, 48, HIGH), facingOut(47, 62, HIGH), facingOut(43, 77, HIGH), facingOut(43, 92, HIGH), facingOut(48, 107, HIGH)].map((knot, i) => ({ ...knot, lips: i % 2 ? [0.45, 0.9] : [0.9, 0.45] })),
  },
  { name: "tunnel", color: "lime", steps: 3, knots: [facingOut(52, 124, HIGH), facingOut(50, 143, HIGH), facingOut(43, 159, HIGH)] },
  { name: "far rods", color: "purple", steps: 2, knots: [], form: { kind: "rods", apart: 0.8, radius: 0.15 }, tucked: true },
  { name: "finish", color: "yellow", steps: 3, finish: true, apart: true, shape: { width: 1.5, lips: [0.8, 0.8] }, knots: [facingOut(38, 202, HIGH), facingOut(44, 217, HIGH), facingOut(52, 232, HIGH), facingOut(56, 253, HIGH), facingOut(54, 270, HIGH), facingOut(49, 281, HIGH)] },
];

const sections: Made[] = [
  { ...homeOne, stations: [...homeOne.stations] },
  ...course(outside, shelf),
  { ...homeTwo, stations: [...homeTwo.stations] },
  ...course(inside, inner),
  ...course(outer),
];
const named = (title: string) => sections.find(({ name }) => name === title)!;
const plain = { width: 1.4, rim: 0, lips: [0.4, 0.4] } as const;
{
  const facing = (it: Station, turned = 1): Station => ({ ...it, rolling: undefined, heading: scale(it.heading, turned) });
  const rodsBetween = (title: string, before: string, after: string, middle: Knot[]) => {
    const [from, to] = [facing(named(before).stations.at(-1)!), facing(named(after).stations[0]!)];
    const near = (it: Station, on: number, above: number) => add(it.at, add(scale(it.heading, on), scale(it.up, above)));
    named(title).stations = course([{ name: title, color: "purple", steps: 1, knots: [{ ...from, at: near(from, -0.5, -0.1) }, { ...from, at: near(from, -0.1, 0) }, ...middle, { ...to, at: near(to, 0.15, 0.12) }, { ...to, at: near(to, 0.5, 0) }] as Knot[] }])[0]!.stations;
  };
  rodsBetween("nest rods", "fork", "waves", [onSeam(411, NEST), onSeam(419, NEST)]);
  rodsBetween("far rods", "tunnel", "finish", [facingOut(38, 172, HIGH), facingOut(36, 187, HIGH)]);
}
named("funnel").stations = [{ at: FUNNEL.at, heading: vec(0, 0, 1), up: UP, ...plain }];
const enters = named("lantern lane").stations.at(-1)!.heading;
named("lantern").stations = [{ at: scale(lanternOut, SHELL), heading: enters, up: scale(lanternOut, -1), ...plain }];
const leaves = named("lift").stations[0]!.heading;
named("lantern's other end").stations = [{ at: scale(lanternOut, 5.75), heading: leaves, up: lanternOut, ...plain }];
const HUB = towards(63, 354);
named("roundabout").stations = [{ at: scale(HUB, 7.15), heading: named("wavy wall").stations[0]!.heading, up: HUB, ...plain }];

// ---- What stands on the lanes.

/** A round peg with a domed head, through a floor so that it shows beneath. */
const peg = (foot: Vec3, up: Vec3, color: Moulding["color"], radius = 0.2, height = 0.85): Moulding => ({
  color,
  shape: turnedSolid(foot, up, [[-0.34, 0], [-0.34, radius], [height - radius * 0.8, radius], [height - radius * 0.35, radius * 0.82], [height - radius * 0.08, radius * 0.45], [height, 0]], 18),
});
/** A hoop around a lane, so far along it. */
const around = (title: string, far: number, color: Moulding["color"], inner = 1.02, long = 0.45, high = 0.42): Moulding => {
  const line = along(named(title).stations);
  const { heading } = line.ringAt(far);
  return tube(add(line.spot(far, 0, high), scale(heading, -long / 2)), heading, color, inner, inner + 0.17, long, 40);
};
const stationAt = (title: string, far: number): Station => {
  const { at, heading, up } = along(named(title).stations).ringAt(far);
  return { at, heading, up, ...plain };
};

/** How far along each peg stands, and how far to the right of the middle. */
export const PEGS = [[3.9, 0.38], [5.4, -0.38], [6.9, 0.38], [8.3, -0.38]] as const;
const pegLane = along(named("pegs").stations);
const pegs = PEGS.map(([far, right]) => peg(pegLane.spot(far, right), pegLane.ringAt(far).up, "purple"));
/** The left way ends at a wall. */
const forked = wallOn(named("fork").stations, "orange", [[1.7, 0], [3.2, 0], [4.1, -1.5]], 0.75);
const gates = ([[1.45, -1.35, 0.05], [3.05, 1.35, -0.05]] as const).map(([far, from, to]) => wallOn(named("gates").stations, "purple", [[far, from], [far, to]], 0.75));

const door = swingDoor(stationAt("gate", 1.25), { portal: "purple", door: "lime" });
named("gate").flaps = [door.door];

{
  const middle = (HAMMOCK.from + HAMMOCK.to) / 2;
  const hammock = named("hammock");
  const slung = (z: number): Station[] =>
    [[-0.93, 0.35, 0, 1], [-0.93, 0.95, 0, 1], [-0.5, HAMMOCK.hung + 0.07, 0.8, 0.45], [0, HAMMOCK.hung + 0.13, 1, 0], [0.5, HAMMOCK.hung + 0.07, 0.8, -0.45], [0.93, 0.95, 0, -1], [0.93, 0.35, 0, -1]].map(([x, y, dx, dy]) => ({
      at: vec(x!, HAMMOCK.y + y!, z), heading: vec(dx!, dy!, 0), up: vec(-dy!, dx!, 0), width: 0.3, rim: 0, thickness: 0.16,
    }));
  hammock.hinge = {
    at: vec(0, HAMMOCK.y + HAMMOCK.hung, middle), axis: vec(0, 0, 1), limits: [-22 * DEGREE, 22 * DEGREE], drag: 4,
    axle: { from: 0.72, to: 1.5, light: true }, bars: [slung(HAMMOCK.from + 0.28), slung(HAMMOCK.to - 0.28)],
  };
}

/** A gate that hangs by its side from a post beside the lane, and opens ahead only. */
function gardenGate(on: Station, side: 1 | -1): { flap: Flap; post: Moulding[] } {
  const { place, ahead, above, right } = frame(on);
  const aside = 1.12;
  const reach = aside + 0.6;
  const leaf = (x: number): Station => ({ at: place(0.08, 0.98, side * (aside - x)), heading: scale(right, -side), up: ahead, width: 0.5, rim: 0, thickness: 0.16 });
  return {
    flap: {
      color: "orange", at: place(0, 0.98, side * aside), axis: scale(above, side), limits: [0, 78 * DEGREE], drag: 3,
      axle: { from: 0.12, to: 0.62, light: true },
      bars: [[leaf(-0.15), leaf(reach)]],
    },
    post: [strut("purple", place(0, -0.15, side * 0.8), place(0, -0.15, side * (aside + 0.28)), above, 0.6, 0.3), strut("purple", place(0, -0.2, side * (aside + 0.35)), place(0, 1.65, side * (aside + 0.35)), scale(right, -side), 0.5, 0.2), strut("purple", place(0, 1.6, side * (aside + 0.4)), place(0, 1.6, side * (aside - 0.25)), above, 0.5, 0.2)],
  };
}
const garden = ([[1.9, 1], [4.3, -1]] as const).map(([far, side]) => gardenGate(stationAt("garden gates", far), side));
named("garden gates").flaps = garden.map(({ flap }) => flap);

/** Between the lantern's two ends stand bars, with a ring about them halfway. Over the ways in and out they are half as long. */
const lantern: Moulding[] = [];
{
  const [top, bottom] = [scale(lanternOut, SHELL), scale(lanternOut, 5.75)];
  const middle = scale(lanternOut, (SHELL + 5.75) / 2);
  const wall = LANTERN.radius + 0.08;
  const [doorIn, doorOut] = [scale(enters, -1), leaves];
  const across = cross(lanternOut, doorOut);
  lantern.push(tube(add(middle, scale(lanternOut, -0.13)), lanternOut, "purple", LANTERN.radius, LANTERN.radius + 0.17, 0.26, 48));
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) * 36) * DEGREE;
    const out = add(scale(doorOut, Math.cos(a)), scale(across, Math.sin(a)));
    const clear = (way: Vec3) => dot(out, unit(way)) < 0.62;
    const post = (from: Vec3, to: Vec3) => strut("yellow", add(from, scale(out, wall)), add(to, scale(out, wall)), out, 0.22, 0.16);
    if (clear(doorIn) && clear(doorOut)) lantern.push(post(top, bottom));
    else lantern.push(clear(doorIn) ? post(top, middle) : post(middle, bottom));
  }
}

const roundabout: Moulding[] = [];
{
  const { at, up, heading } = named("roundabout").stations[0]!;
  const ahead = unit(subtract(heading, scale(up, dot(heading, up))));
  const right = cross(ahead, up);
  roundabout.push(tube(at, up, "purple", 0.45, 0.72, 0.8, 40), rivet(at, up, 0.3));
  // The short way about is closed off.
  roundabout.push(strut("purple", add(at, add(scale(right, 0.65), scale(up, 0.35))), add(at, add(scale(right, 2.05), scale(up, 0.35))), up, 0.18, 0.75));
}
const tunnel = [0.6, 1.5, 2.4, 3.3, 4.2].map((far, i) => around("tunnel", far, i % 2 ? "yellow" : "purple", 1.02, 0.32));
const stop = (() => {
  const { place, above, ahead } = frame(named("finish").stations.at(-1)!);
  return strut("yellow", place(0.05, -0.28), place(0.05, 0.85), ahead, 1.8, 0.18) && plate({ at: place(0.02, 0.9), heading: ahead, up: above }, "yellow", [[-0.9, -0.1], [0.9, -0.1], [0.9, 0.1], [-0.9, 0.1]], [], 1.2);
})();

// ---- The nest itself.

const nest: Moulding[] = [
  hoop("purple", UP, HOOPS - 0.22, 0.7),
  hoop("purple", towards(0, 45), HOOPS - 0.22, 0.7),
  hoop("purple", UP, HOOPS - 0.22, 0.6, { off: 3.6 }),
  hoop("purple", UP, HOOPS - 0.22, 0.6, { off: -4 }),
];
const dressing: Record<string, Moulding[]> = {
  pegs: [...nest, ...pegs],
  fork: [forked],
  gates,
  gate: [door.portal],
  catch: [around("catch", 2.6, "purple", 1.0, 0.36, 0.36)],
  "way out": [around("way out", 0.22, "purple", 1.0, 0.36, 0.36)],
  "garden gates": garden.flatMap(({ post }) => post),
  lantern,
  roundabout,
  tunnel,
  finish: [stop],
};
for (const [title, mouldings] of Object.entries(dressing)) named(title).mouldings = mouldings;


const TIP = 20;
function heldAt(around: number, turned: number): Quat {
  const [sin, cos] = [Math.sin(around * DEGREE), Math.cos(around * DEGREE)];
  return multiply(fromRotationVector(vec(0, turned * DEGREE, 0)), fromRotationVector(scale(vec(-sin, 0, -cos), TIP * DEGREE)));
}
function waiting({ hollow }: { hollow: Station }): Vec3 {
  const [up, back] = [unit(hollow.up), scale(unit(hollow.heading), -1)];
  return add(add(hollow.at, scale(up, 2.6)), scale(add(scale(up, -Math.cos(TIP * DEGREE)), scale(back, Math.sin(TIP * DEGREE))), 2.08));
}

const total = (until: string) => sections.slice(0, sections.findIndex(({ name }) => name === until)).reduce((sum, { steps }) => sum + steps, 0);
export const ball: Track = {
  start: waiting(start),
  opening: heldAt(270, -20),
  later: [{ step: total("second home") + 1, start: waiting(again), opening: heldAt(180, 70) }],
  ring: "purple",
  sections,
};
