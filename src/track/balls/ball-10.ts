import { SHELL_RADIUS } from "../../dimensions";
import { type Vec3, add, conjugate, cross, dot, fromUpTo, length, scale, subtract, unit } from "../../simulation/vector";
import { type Section, type Station, type Track, type TrackColor, restingOn } from "../index";
import { home, moulded } from "../moulded";
import { type Moulding, type Plane, arc, fence, plate, rivet, tube } from "../mouldings";
import { seesaw } from "../mainstays";
import { swingingCarrier } from "../moving-obstacles";
import { turnedSolid } from "../shapes";
import { frame } from "./ball-4-machines";
import { ribbed, rosette } from "./ball-10-backs";
import { type Place, type Shape, UP, bigWheel, bumper, coconuts, from, mix, on, onwards, out, rollingBarrel, row, sum, track, upwards, v, walk } from "./ball-10-rides";

/**
 * The fairground. Rides stand all around the inside of the shell, and the marble goes up to one
 * and down the next: slalom and tunnel, over the top through the barrel, down the pinball table,
 * past the coconuts, around the little loop and into the big wheel; from the second home over
 * the humps, around the teacup, up with the swing and across the tightrope. Then it goes in over
 * the top to the helter-skelter in the middle, into the whirl and down the cups.
 *
 * Directions around the ball are in degrees from the front: 90 is right, 180 back, 270 left.
 */
export const name = "The fairground";

const DEGREE = Math.PI / 180;
const lane: Shape = { width: 1.5, lips: [0.5, 0.5] };
const last = <T>(list: readonly T[]): T => list.at(-1)!;

/** The same place, moved on along its heading by so much. */
const later = (station: Station, by: number): Station => ({ ...station, at: add(station.at, scale(unit(station.heading), by)) });

const RIM = SHELL_RADIUS - 0.02;
/** A square peg from some plastic straight out to the shell. It starts at `root`, which should lie inside that plastic. */
function peg(root: Vec3, color: TrackColor, facing: Vec3 = UP, wide = 0.8, thick = 0.5): Moulding {
  const way = unit(root);
  const up = unit(subtract(facing, scale(way, dot(facing, way))));
  const [half, near] = [wide / 2, length(root)];
  return plate({ at: scale(up, thick / 2), heading: way, up }, color, [[-half, near], [half, near], [half, RIM - 0.25], [half - 0.12, RIM], [0.12 - half, RIM], [-half, RIM - 0.25]], [], thick);
}
/** The same from beneath the floor of some track. */
const pegged = (station: Station, color: TrackColor, wide = 0.8) => peg(frame(station).place(0, -0.22), color, station.heading, wide);
/** A pair of rivets side by side through the floor of some track, seen from behind it. */
const riveted = (station: Station, back = 0, deep = 0.3): Moulding[] => {
  const { place, above } = frame(station);
  return [0.42, -0.42].map((aside) => rivet(place(back, -deep, aside), scale(above, -1), 0.2));
};
/** A hoop that stands over some track, for the marble to pass through. */
const hoop = (station: Station, color: TrackColor, inner = 1.02, long = 0.4): Moulding => {
  const { place, ahead } = frame(station);
  return tube(place(-long / 2, 0.42), ahead, color, inner, inner + 0.17, long, 36);
};
const floorOf = (station: Station): Plane => ({ at: station.at, heading: station.heading, up: station.up });

/** A place by its direction, how far out from the upright axis and how high, with a floor that leans in by so many degrees: 0 is level, 90 a wall. */
const spot = (around: number, far: number, y: number, leans = 0, rest: Partial<Place> = {}): Place => ({
  at: add(scale(out(around), far), v(0, y, 0)),
  up: add(scale(UP, Math.cos(leans * DEGREE)), scale(out(around), -Math.sin(leans * DEGREE))),
  ...rest,
});

// ---- Home, low in front, and the slalom up to the tunnel ----

const start = home({ color: "yellow", out: out(-9, -30), down: v(0, -1, 0), leaves: "right", level: 60 });
const slalomAt = [on(35, -41, { far: 8.05 }), on(37.5, -30), on(38.5, -19)];
const slalom: Section = {
  name: "slalom",
  color: "yellow",
  steps: 4,
  stations: track(
    [from(start.end), { at: v(1.75, -6.2, 3.85), up: v(-0.1, 1, -0.2), heading: v(0.96, -0.02, 0.28), width: 1.7 }, ...slalomAt.map((place) => ({ ...place, width: 2.5 })), on(38, -9, { width: 1.5 })],
    { width: 2.5, lips: [0.55, 0.55] },
  ),
};
slalom.mouldings = [
  ...[2, 3, 4].map((i, k) => {
    const side = k % 2 ? -1 : 1;
    return fence(floorOf(slalom.stations[i]!), "purple", [[side * 1.3, 0.15], [side * 0.5, 0], [side * 0.02, -0.12]], 0.6, 0.3);
  }),
  pegged(slalom.stations[3]!, "yellow", 1),
];

// ---- Ghost train: a tunnel ----

const tunnel: Section = {
  name: "ghost train",
  color: "purple",
  steps: 3,
  stations: track([from(last(slalom.stations)), on(38, -9), on(35.5, 1, { lean: 12 }), on(37.5, 11, { lean: -12 }), on(35.5, 21, { lean: 8 }), on(34, 30)], lane),
};
tunnel.mouldings = [
  ...[1, 2, 3, 4].map((i) => hoop(tunnel.stations[i]!, i % 2 ? "orange" : "lime", 1.0, 0.75)),
  ...riveted(tunnel.stations[0]!, 0.4),
];

// ---- Over the top by the rolling barrel ----

const BARREL_AT = { around: 70, up: 52 };
const barrelMiddle = scale(out(BARREL_AT.around, BARREL_AT.up), 8.15);
const barrel = rollingBarrel({
  at: add(barrelMiddle, scale(onwards(BARREL_AT.around), -1.78)),
  heading: onwards(BARREL_AT.around),
  up: scale(out(BARREL_AT.around, BARREL_AT.up), -1),
  colors: { barrel: "lime", bands: "orange", holds: "purple" },
});
const onTop: Section = {
  name: "up to the barrel",
  color: "yellow",
  steps: 1,
  stations: track([from(last(tunnel.stations)), on(34, 30), on(37, 42), from(barrel.entry)], { width: 1.5, lips: [0.55, 0.55] }),
  mouldings: [...barrel.hoops, ...[-1.1, 1.1].map((x) => peg(add(scale(out(BARREL_AT.around, BARREL_AT.up), 8.8), scale(onwards(BARREL_AT.around), x)), "purple", onwards(BARREL_AT.around), 0.5, 0.3))],
};

// ---- Down the pinball table ----

const TABLE = { around: 108, up: 3, far: 7.2, half: 3.4, width: 4 };
const tableOut = out(TABLE.around, TABLE.up);
const tableDown = scale(upwards(TABLE.around, TABLE.up), -1);
/** On the table: so far down from its middle and to the right of the marble. */
export const onTable = (x: number, y: number): Vec3 => sum(scale(tableOut, TABLE.far), scale(tableDown, y), scale(cross(tableDown, scale(tableOut, -1)), x));
const table = (y: number, width = TABLE.width): Place => ({ at: onTable(0, y), up: scale(tableOut, -1), heading: tableDown, width });
const tablePlane: Plane = { at: onTable(0, 0), heading: tableDown, up: scale(tableOut, -1) };
const pinball: Section = {
  name: "pinball",
  color: "orange",
  steps: 5,
  stations: track(
    [from(barrel.exit), { ...on(103.5, 46.5, { far: 8.4 }), heading: subtract(onwards(103.5), upwards(103.5, 46.5)) }, { ...on(108, 37, { far: 8.25 }), heading: scale(upwards(108, 37), -1) }, table(-TABLE.half, 1.8), table(-TABLE.half + 0.8), table(TABLE.half - 0.4), table(TABLE.half + 0.4, 3.6), table(TABLE.half + 0.9, 1.6)],
    { width: 1.6, lips: [0.6, 0.6] },
  ),
  mouldings: [
    ...([[0, -1.75, 0.5, "purple"], [-1.1, 0, 0.42, "lime"], [1.1, 0, 0.42, "yellow"], [0, 1.6, 0.34, "purple"]] as const).map(([x, y, r, color]) => bumper(tablePlane, [x, y], r, color)),
    // Two flippers lead to the way out.
    ...[1, -1].map((side) => fence(tablePlane, "yellow", [[side * 1.95, 2.35], [side * 0.78, 3.35]], 0.55, 0.24)),
    peg(onTable(0, 0.6), "orange", UP, 1.2, 0.6),
  ],
};

// ---- Three terraces around the bottom, behind on the right ----

const TREAD: Shape = { width: 1.9, lips: [0.6, 0.6] };
const terrace = (i: number, color: TrackColor, places: Place[]): Section => ({ name: `terrace ${i}`, color, steps: 1, stations: track(places, TREAD) });
const terraces = [
  terrace(1, "lime", [spot(108.5, 7.68, -3.85, 64, { heading: tableDown }), spot(112, 6.9, -4.85, 45), spot(123, 6.1, -5.3, 32)]),
  terrace(2, "yellow", [spot(121.5, 6.0, -5.72, 34, { heading: onwards(121) }), spot(139, 5.75, -5.8, 36, { heading: onwards(139) })]),
  terrace(3, "lime", [spot(136.5, 5.8, -6.18, 38, { heading: onwards(136) }), ...walk(146, -47, 88, [{ go: 2.8, turn: -88 }], 8.35)]),
];
terraces[2]!.mouldings = [pegged(terraces[2]!.stations[2]!, "lime", 1)];

// ---- The coconut shy, and the little loop ----

const shyLane = track([from(last(terraces[2]!.stations)), on(161.5, -25, { width: 2.7 }), on(161, -18, { width: 2.7 }), on(160, -10, { width: 2.7 }), on(159, -1, { width: 1.4 })], { width: 1.7, lips: [0.6, 0.6] });
const shyOne = coconuts(shyLane[1]!, [-0.62, 0.62], { frame: "yellow", coconut: "purple" });
const shyTwo = coconuts(shyLane[3]!, [0], { frame: "yellow", coconut: "purple" });
const shy: Section = {
  name: "coconut shy",
  color: "orange",
  steps: 3,
  stations: shyLane,
  mouldings: [...shyOne.frame, shyOne.bar, ...shyTwo.frame, shyTwo.bar, pegged(shyLane[2]!, "orange", 1)],
};

const LOOP = { around: 158, up: 11, radius: 1.67, shift: 2.25 };
const loopAt = on(LOOP.around, LOOP.up);
const looped = (degrees: number): Place => {
  const [sin, cos] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)];
  const [ahead, above] = [upwards(LOOP.around, LOOP.up), loopAt.up!];
  return {
    at: sum(loopAt.at, scale(above, LOOP.radius * (1 - cos)), scale(ahead, LOOP.radius * sin), scale(onwards(LOOP.around), (LOOP.shift * degrees) / 360)),
    up: add(scale(above, cos), scale(ahead, -sin)),
    heading: sum(scale(ahead, cos), scale(above, sin), scale(onwards(LOOP.around), LOOP.shift / (2 * Math.PI * LOOP.radius))),
  };
};
const loop: Section = {
  name: "little loop",
  color: "lime",
  steps: 4,
  stations: track([from(last(shyLane)), ...row(12, (t) => looped(360 * t))], { width: 1.4, lips: [0.55, 0.55] }),
};

// ---- The big wheel at the top ----

const WHEEL = { around: 191, up: 41, far: 6.6 };
export const wheel = bigWheel({
  at: scale(out(WHEEL.around, WHEEL.up), WHEEL.far),
  axis: upwards(WHEEL.around, WHEEL.up),
  low: out(WHEEL.around, WHEEL.up),
  apart: 45,
  colors: { wheel: "purple", spokes: "yellow", board: "lime" },
});
const boarding: Section = {
  name: "way up to the wheel",
  color: "yellow",
  steps: 2,
  stations: track([from(last(loop.stations)), on(175, 20, { far: 8.1, lean: 10 }), on(176.5, 30, { far: 8, lean: 24 }), from(wheel.entry)], { width: 1.45, lips: [0.6, 0.6] }),
  mouldings: [wheel.board],
};

// ---- The cakewalk down to the second home ----

const sway = (around: number, up: number, lean: number, far: number): Place => on(around, up, { lean, far });
const cakewalk: Section = {
  name: "cakewalk",
  color: "orange",
  steps: 3,
  stations: track([from(later(wheel.exit, 0.15)), sway(207, 32, 22, 7.9), sway(211.5, 23.5, 3, 7.9), sway(214.5, 15, -13, 7.9), sway(216.5, 6, 13, 7.9), sway(217.5, -2.5, -6, 7.85), spot(220.5, 7.29, -1.4, 34, { heading: add(scale(out(222), -0.83), v(0, -0.56, 0)) })], { width: 1.7, lips: [0.85, 0.85] }),
};
const second = home({ color: "purple", out: out(221, -6), down: v(0, -1, 0), leaves: "right", level: 75 });
const secondHome: Section = { ...second.sections[0]!, name: "second home" };

// ---- Over the humps to the teacup ----

const HUMPS = { from: 248, to: 279, count: 2 };
const humps: Section = {
  name: "humps",
  color: "lime",
  steps: 3,
  stations: track(
    [from(second.end), ...row(HUMPS.count * 6, (t) => {
      const swell = 0.17 * (1 - Math.cos(t * HUMPS.count * 2 * Math.PI));
      const lean = mix(12, 32, t);
      const around = mix(HUMPS.from, HUMPS.to, t);
      const flat = spot(around, mix(5.5, 5.75, t), mix(-3.9, -5.4, t), lean);
      return { ...flat, at: add(flat.at, scale(flat.up!, swell)) };
    })],
    { width: 1.5, lips: [0.6, 0.6] },
  ),
};

const teacupAt = spot(317, 5.0, -5.5, 34);
/** Its way out leads straight up the side of the shell. */
const teacupFrame = frame({ at: teacupAt.at, up: teacupAt.up!, heading: out(317) });
const TEACUP = { radius: 1.85, wall: 0.75, entry: 95 };
{
  // The way in, just over the edge of its floor.
  const { way, place, above } = teacupFrame;
  const [cos, sin] = [Math.cos(TEACUP.entry * DEGREE), Math.sin(TEACUP.entry * DEGREE)];
  const end: Place = { at: place(1.8 * cos, 0.08, 1.8 * sin), up: above, heading: way(-cos, 0, -sin), width: 1.4, lips: [0.6, 0.6] };
  humps.stations = [...humps.stations, ...track([from(last(humps.stations)), end], lane).slice(1)];
}
const teacup: Section = {
  name: "teacup",
  color: "purple",
  steps: 1,
  stations: [{ at: teacupAt.at, up: teacupFrame.above, heading: teacupFrame.ahead, width: 1.5, rim: 0, lips: [0, 0] }],
  form: { kind: "dish", radius: TEACUP.radius, wall: TEACUP.wall, gaps: [{ at: 0, wide: 56 }, { at: TEACUP.entry, wide: 58 }] },
  mouldings: [tube(teacupFrame.place(0, -0.05), teacupFrame.above, "yellow", 0.34, 0.56, 0.75, 28)],
};

// ---- Up with the swing, and over the tightrope ----

const swingFrom = track([{ at: teacupFrame.place(TEACUP.radius + 0.22, -0.06), up: teacupFrame.above, heading: teacupFrame.ahead }, on(317, -30), on(317, -23)], lane);
const rising: Section = { name: "way up to the swing", color: "yellow", steps: 1, stations: swingFrom };
const swing = moulded(swingingCarrier(last(swingFrom), { colors: { track: "orange", cradle: "lime" }, lip: 0.25 }), { colors: { "off-white": "purple" } });

// The landing stage begins a little later, clear of the higher lips of what swings past it.
const landing = last(swing.sections);
landing.stations = [later(landing.stations[0]!, 0.05), ...landing.stations.slice(1)];

const swungTo = (Math.asin(unit(swing.end.at).y) * 180) / Math.PI;
const ROPE = { around: 317, from: swungTo + 1, to: 53 };
const ropeAt = (up: number, deeper = 0) => on(ROPE.around, up, { far: mix(length(swing.end.at), 8.2, (up - swungTo) / (ROPE.to - swungTo)) + deeper });
const tightrope: Section = {
  name: "tightrope",
  color: "purple",
  steps: 1,
  stations: track([ropeAt(ROPE.from - 4, 0.13), ...[0, 0.5, 1].map((t) => ropeAt(mix(ROPE.from, ROPE.to, t))), ropeAt(ROPE.to + 3, 0.13)], lane),
  form: { kind: "rods", apart: 0.8, radius: 0.15 },
  tucked: true,
};

// ---- In over the top to the helter-skelter ----

/** The middle of the tower, a little to the front of the ball's own. */
const HUB = v(-0.68, 0, 0.92);
/** A place around the tower, as `spot` is around the middle of the ball. */
const about = (...args: Parameters<typeof spot>): Place => {
  const place = spot(...args);
  return { ...place, at: add(place.at, HUB) };
};
const SLIDE = { around: 480, turns: 2, top: 3.95, bottom: -0.8, narrow: 1.95, broad: 2.68 };
const over: Section = {
  name: "over the top",
  color: "yellow",
  steps: 3,
  stations: track(
    [
      ...walk(ROPE.around, ROPE.to, 0, [{ go: 1.7, turn: 70, places: 1 }], 8.3),
      ...[0.17, 0.34, 0.51, 0.68, 0.84].map((t) => about(mix(340, SLIDE.around, t), mix(3.05, SLIDE.narrow, t), mix(8.25, SLIDE.top, t), mix(152, 6, t))),
      about(SLIDE.around, SLIDE.narrow, SLIDE.top, 6, { heading: add(onwards(SLIDE.around), v(0, (SLIDE.bottom - SLIDE.top) / SLIDE.turns / (2 * Math.PI * SLIDE.narrow), 0)) }),
    ],
    { width: 1.5, lips: [0.6, 0.6] },
  ),
};
const slide: Section = {
  name: "helter-skelter",
  color: "orange",
  steps: 8,
  stations: track(
    [
      from(last(over.stations)),
      ...row(Math.round(SLIDE.turns * 12), (t) => about(SLIDE.around + 360 * SLIDE.turns * t, mix(SLIDE.narrow, SLIDE.broad, t), mix(SLIDE.top, SLIDE.bottom, t), 6)).slice(1),
      ...[30, 60].map((more) => about(SLIDE.around + 360 * SLIDE.turns + more, SLIDE.broad - more / 90, SLIDE.bottom - more / 200, 4)),
    ],
    { width: 1.5, lips: [0.3, 0.85] },
  ),
};
/** The tower that it winds around, in stripes, wider below, with a roof and a mast. */
const tower: Moulding[] = [];
{
  const [top, bottom] = [SLIDE.top + 1.1, SLIDE.bottom + 1.3];
  const wide = (y: number) => mix(SLIDE.narrow, SLIDE.broad, (SLIDE.top - y) / (SLIDE.top - SLIDE.bottom)) - 0.8;
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const [a, b] = [mix(bottom, top, i / bands), mix(bottom, top, (i + 1) / bands)];
    const [ra, rb] = [wide(a), wide(b)];
    tower.push({ color: i % 2 ? "yellow" : "purple", shape: turnedSolid(add(HUB, v(0, a, 0)), UP, [[0, ra - 0.18], [0, ra], [0, ra], [b - a, rb], [b - a, rb], [b - a, rb - 0.18], [b - a, rb - 0.18], [0, ra - 0.18]], 40) });
  }
  tower.push({ color: "lime", shape: turnedSolid(add(HUB, v(0, top - 0.05, 0)), UP, [[0, 0], [0, 1.35], [0, 1.35], [0.12, 1.35], [0.12, 1.35], [1.0, 0.2], [1.0, 0.2], [RIM - top - 0.05, 0.2], [RIM - top - 0.05, 0]], 36) });
}
slide.mouldings = tower;

// ---- The whirl and the cups to the finish ----

const WHIRL = { hole: 0.8, radius: 2.7, depth: 1.25, y: -3.05 };
const whirl: Section = {
  name: "whirl",
  color: "purple",
  steps: 1,
  stations: [{ at: add(HUB, v(0, WHIRL.y, 0)), heading: v(0, 0, 1), up: UP, width: 1.5, rim: 0 }],
  form: { kind: "bowl", ...WHIRL, turns: "left", length: 14 },
  // A wall for a marble that comes off the slide at a run. It leaves room for the end of that.
  mouldings: [
    fence(
      { at: add(HUB, v(0, WHIRL.y + WHIRL.depth - 0.12, 0)), heading: v(0, 0, -1), up: UP },
      "yellow",
      arc(0, 0, WHIRL.radius + 0.06, SLIDE.around + 360 * SLIDE.turns + 66 - 90, SLIDE.around + 360 * SLIDE.turns + 66 + 252 - 90),
      1.1,
    ),
  ],
};
const CUP = { radius: 1.2, wall: 0.6, apart: 2.9 };
const cupsAt = [add(HUB, v(0, -4.35, 0)), sum(HUB, scale(out(72), CUP.apart), v(0, -5.7, 0))];
/** Three broad hangers from the whirl down to the cup beneath it, clear of its way out. */
const hangers = (at: Vec3, open: number): Moulding[] =>
  [90, 180, 270].map((more) => plate({ at: add(at, scale(out(open + more), 1.5)), heading: UP, up: out(open + more) }, "lime", [[-0.35, -0.25], [0.35, -0.25], [0.5, 1.22], [-0.5, 1.22]], [], 0.2));
const cups = cupsAt.map((at, i): Section => {
  const color = (["lime", "orange"] as const)[i]!;
  return {
    name: `cup ${i + 1}`,
    color,
    steps: 1,
    stations: [{ at, heading: out([72, 172][i]!), up: UP, width: 1.5, rim: 0, lips: [0, 0] }],
    form: { kind: "dish", radius: CUP.radius, wall: CUP.wall, gaps: [{ at: 0, wide: 66 }] },
    mouldings: [tube(add(at, v(0, -0.36, 0)), UP, color, 0.72, 0.9, 0.2, 32), rivet(add(at, v(0, -0.2, 0)), v(0, -1, 0), 0.26), ...(i === 0 ? hangers(at, 72) : [peg(add(at, v(0, -0.15, 0)), color, onwards(72), 0.7)])],
  };
});

// ---- The seesaw at the very bottom, and the finish ----

const under: Section = {
  name: "way to the seesaw",
  color: "lime",
  steps: 1,
  stations: track(
    [
      { at: v(2.52, -6.85, 0.5), heading: v(0, -0.07, -1), width: 1.8 },
      { at: v(2.52, -6.96, -0.6), heading: v(0, -0.07, -1) },
      { at: v(2.21, -7.05, -1.37), heading: v(-1, -0.07, -1) },
      { at: v(1.44, -7.09, -1.69), heading: v(-0.99, -0.05, 0), width: 1.7, lips: [0.5, 0.5] },
    ],
    { width: 1.5, lips: [0.6, 0.6] },
  ),
};
const board = moulded(seesaw(last(under.stations)), { colors: { marigold: "orange", "off-white": "purple" } });
const lowEnd = last(board.sections).stations.at(-1)!.at;
/** A place on the way round from the seesaw, by how far on from its end, with its floor leaning in. */
const low = (left: number, y: number, z: number, leans: number, heading: Vec3, rest: Partial<Place> = {}): Place => ({
  at: v(lowEnd.x - left, y, z),
  up: v(Math.sin(leans * DEGREE), Math.cos(leans * DEGREE), 0),
  heading,
  ...rest,
});
const lastStations = track([from(later(board.end, 0.16)), low(1.3, -7.24, lowEnd.z + 0.48, 14, v(-1, 0.1, 1)), low(1.7, -7.08, lowEnd.z + 1.6, 25, v(0.05, 0.03, 1))], { width: 1.7, lips: [0.6, 0.7] });
const lastLane: Section = { name: "last lane", color: "lime", steps: 1, stations: lastStations };
const finish: Section = {
  name: "finish cup",
  color: "yellow",
  steps: 1,
  finish: true,
  stations: track([from(last(lastStations)), low(1.7, -7.08, lowEnd.z + 2.3, 26, v(0.05, 0.01, 1), { width: 1.8 }), low(1.62, -7.05, lowEnd.z + 3, 26, v(0.16, 0.02, 1), { width: 1.8 })], { width: 1.9, lips: [0.75, 0.75] }),
};
{
  // Closed at its far end.
  const { place, ahead, above } = frame(last(finish.stations));
  finish.mouldings = [plate({ at: place(0.12, 0), heading: above, up: ahead }, "yellow", [[-1.05, -0.3], [1.05, -0.3], [1.05, 0.75], [0.85, 0.95], [-0.85, 0.95], [-1.05, 0.75]], [], 0.24)];
}

// ---- Keels, pegs and rosettes behind it all ----

const more = (section: Section, ...mouldings: Moulding[]) => {
  section.mouldings = [...(section.mouldings ?? []), ...mouldings];
};
/** A tall foot from beneath something out to the shell. */
const foot = (from: Vec3, color: TrackColor, facing: Vec3, wide = 0.8) => peg(from, color, facing, wide, 0.4);
for (const section of [slalom, onTop, ...terraces, shy, loop, boarding, cakewalk, rising, over, under]) more(section, ...ribbed(section.stations, section.color!));
more(slalom, ...ribbed(start.sections[0]!.stations, "yellow", { from: 1.6 }));
more(cakewalk, ...ribbed(second.sections[0]!.stations, "purple", { from: 1.6 }), pegged(cakewalk.stations[2]!, "orange"));
more(humps, ...ribbed(humps.stations, "lime", { to: 4.2 }), pegged(humps.stations[5]!, "lime"));
more(boarding, pegged(boarding.stations[1]!, "yellow"));
more(over, pegged(over.stations[1]!, "yellow", 1));
more(lastLane, ...ribbed(lastLane.stations, "lime", { to: 1.1 }), pegged(last(lastLane.stations), "lime"));
more(under, pegged(under.stations[1]!, "lime"), foot(v(-1.44, -7.9, -1.74), "purple", v(1, 0, 0), 0.9));
more(pinball, ...rosette({ at: add(onTable(0, 0), scale(tableOut, 0.28)), heading: tableDown, up: tableOut }, "orange", [0.7, 1.7], 8));
more(teacup, ...rosette({ at: teacupFrame.place(0, -0.2), heading: teacupFrame.ahead, up: scale(teacupFrame.above, -1) }, "purple", [0.6, 1.5], 6));

const sections: Section[] = [
  ...start.sections,
  slalom,
  tunnel,
  onTop,
  barrel.section,
  pinball,
  ...terraces,
  shy,
  ...shyOne.sections,
  ...shyTwo.sections.map((it) => ({ ...it, name: "coconut 3" })),
  loop,
  boarding,
  wheel.section,
  cakewalk,
  secondHome,
  humps,
  teacup,
  rising,
  ...swing.sections,
  tightrope,
  over,
  slide,
  whirl,
  ...cups,
  under,
  ...board.sections,
  lastLane,
  finish,
];
const stepOf = (section: Section) => sections.slice(0, sections.indexOf(section)).reduce((all, { steps }) => all + steps, 1);

export const ball: Track = {
  start: restingOn(start.hollow),
  opening: conjugate(fromUpTo(start.hollow.up)),
  later: [{ step: stepOf(secondHome), start: restingOn(second.hollow), opening: conjugate(fromUpTo(second.hollow.up)) }],
  ring: "purple",
  sections,
};
