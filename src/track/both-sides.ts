import { MARBLE_RADIUS, SHELL_RADIUS } from "../dimensions";
import { type Vec3, add, cross, dot, fromRotationVector, length, rotate, scale, subtract, unit } from "../simulation/vector";
import { type Edges, type Section, type Station, type Support, type TrackColor, backOf } from "./index";
import { THICKNESS } from "./ribbon";

/**
 * Builders for track that is run on both faces, so that the maze ball must be turned
 * right over. Each starts from a station, in any place and pose, and gives sections to
 * list in that order. The station may end a plain ribbon, whose underside then gains edges
 * little by little. Where a ribbon begins with it instead, give it `back` edges of its own.
 * None holds itself up in the shell: add `strut`s to its sections.
 *
 * Two-faced ribbon needs 0.8 cm of clear height over each face for the marble's top to
 * pass at 1 cm, so keep other plastic at least 1.4 cm from both, measured from the face.
 */

const DEGREE = Math.PI / 180;

/** Directions at a station, square to one another. */
interface Frame {
  at: Vec3;
  ahead: Vec3;
  up: Vec3;
  right: Vec3;
}

function frameOf({ at, heading, up }: Station): Frame {
  const ahead = unit(heading);
  const square = unit(subtract(up, scale(ahead, dot(up, ahead))));
  return { at, ahead, up: square, right: cross(ahead, square) };
}

/** A place so far ahead of a frame, above it and to its right. */
function from({ at, ahead, up, right }: Frame, x: number, y: number, z = 0): Vec3 {
  return add(at, add(scale(ahead, x), add(scale(up, y), scale(right, z))));
}

const edgesOf = ({ rim, rims = [rim, rim] }: Station): Edges => rims;

/** What a builder makes, in playing order, and where to go on from: the last running surface's end. */
export interface Built {
  sections: Section[];
  end: Station;
}

interface Look {
  /** Starts the names of its sections. */
  name: string;
  color: TrackColor;
}

/** From a ribbon's back to the floor of the tray beneath it. A marble passes, and cannot slip out sideways. */
const DROP = 1.45;
/** From a ribbon's end or edge to the wall that stops the marble. */
const LANDING = 1.6;
/**
 * Radius of the bend between the wall and the floor. Were it wide enough for the marble to
 * land in, the bend would turn its whole fall into a dash along the floor.
 */
const HOLLOW = 0.58;

interface Tray {
  /** Height of the wall over the running surface that the marble comes from. */
  stop: number;
  /** How far the floor reaches back beneath the ribbon. */
  under: number;
  width: number;
  rims: Edges;
  /** How far the floor's far end curls up. Over 0.35, a marble on the ribbon's back cannot leave by it. */
  lip: number;
}

/**
 * The running surface that catches a marble which rolls off a ribbon, and carries it back
 * beneath: down a wall, around a bend and along a floor. The frame is that of the end or
 * edge it rolls off, facing outwards.
 */
function tray(edge: Frame, { stop, under, width, rims, lip }: Tray): Station[] {
  const floor = -THICKNESS - DROP;
  const back = scale(edge.ahead, -1);
  const down = scale(edge.up, -1);
  const shape = { width, rim: rims[0], rims };
  const bend = (degrees: number): Station => {
    const [sin, cos] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)];
    return {
      ...shape,
      at: from(edge, LANDING - HOLLOW * (1 - cos), floor + HOLLOW * (1 - sin)),
      heading: add(scale(down, cos), scale(back, sin)),
      up: add(scale(back, cos), scale(edge.up, sin)),
    };
  };
  const reach = 0.45 + 0.9 * lip;
  const tilt = Math.atan(3 * lip);
  return [
    { ...bend(0), at: from(edge, LANDING, stop) },
    bend(0),
    bend(45),
    bend(90),
    { ...shape, at: from(edge, -under + reach, floor), heading: back, up: edge.up },
    {
      ...shape,
      at: from(edge, -under, floor + lip),
      heading: add(scale(back, Math.cos(tilt)), scale(edge.up, Math.sin(tilt))),
      up: add(scale(edge.up, Math.cos(tilt)), scale(edge.ahead, Math.sin(tilt))),
    },
  ];
}

/** A strap that joins a ribbon's edge to the tray slung beneath it. It keeps outside both. */
function strap(edge: Frame, back: number, across: number): Support {
  const side = Math.sign(across);
  const out = scale(edge.right, side);
  const floor = -THICKNESS - DROP;
  const arm = { width: 0.75, rim: 0.03, thickness: 0.2 };
  return {
    stations: [
      { ...arm, at: from(edge, back, -THICKNESS / 2 + 0.1, across - side * 0.3), heading: out, up: edge.up },
      { ...arm, at: from(edge, back, (floor - THICKNESS) / 2, across + side * 0.42), heading: scale(edge.up, -1), up: out },
      { ...arm, at: from(edge, back, floor - THICKNESS / 2 - 0.1, across - side * 0.3), heading: scale(out, -1), up: scale(edge.up, -1) },
    ],
  };
}

export interface EndFlip extends Look {
  /** Centimetres of ribbon, of which the back is run too. At least 5. Defaults to 6. */
  length?: number;
  /** Steps of the front, the tray and the back. Defaults to 2, 1 and 2. */
  steps?: readonly [number, number, number];
  /** Heights of the edges on the front and the back. Defaults to 0.35. */
  rim?: number;
  /** How far the tray reaches back beneath the ribbon. Defaults to 2.8. */
  under?: number;
  /** Height of the tray's wall over the front. Defaults to 0.35. */
  stop?: number;
  /** How far the tray's far end curls up to hold the marble until it is turned over: 0.25 or less. Defaults to that. */
  lip?: number;
}

/**
 * A flip around a ribbon's end. The marble rolls off it into a tray, which turns it back
 * beneath the ribbon. There the maze ball must be rolled right over about the ribbon's
 * length: the marble drops on to the back and runs on to where the ribbon began.
 *
 * - Space: `length` + 1.7 cm along, the ribbon's width + 1.2 cm across; from 1.4 cm over
 *   the front to 2 cm beneath the back, and 1.4 cm beneath the back beyond the tray.
 * - Entered along `start`, as a continuation or by a drop on to it.
 * - Left at `end`, which lies on the back at `start`, heading the other way and upside down.
 *   Whatever joins on to `start` before it is in the way there: run on along its back too.
 * - Harder: a shorter tray (`under`), or a lower wall (`stop`) or `lip`, which a hasty marble overshoots,
 *   and lower or narrower edges. Tipping the end up instead of rolling over throws the marble out.
 */
export function endFlip(start: Station, options: EndFlip): Built {
  const { name, color, length: long = 6, steps = [2, 1, 2], rim = 0.35, under = 2.8, stop = 0.35, lip = 0.25 } = options;
  const { ahead, up } = frameOf(start);
  const at = (x: number): Station => ({
    ...start,
    at: add(start.at, scale(ahead, x)),
    heading: ahead,
    up,
    rim,
    rims: [rim, rim],
    back: [rim, rim],
  });
  const last = at(long);
  const edge = frameOf(last);
  const half = start.width / 2;
  const front: Section = {
    name,
    color,
    steps: steps[0],
    stations: [start, at(long / 2), last],
  };
  const catcher: Section = {
    name: `${name} tray`,
    color: color === "marigold" ? "teal" : "marigold",
    steps: steps[1],
    stations: tray(edge, { stop, under, width: start.width, rims: [0.5, 0.5], lip }),
    supports: [strap(edge, -0.9, half), strap(edge, -0.9, -half)],
  };
  const back = backOf(front, { name: `${name} back`, steps: steps[2] });
  return { sections: [front, catcher, back], end: back.stations.at(-1)! };
}

export interface EdgeFlip extends Look {
  /** Which edge the marble goes around, as it comes. */
  side: "left" | "right";
  /**
   * Whether the back is run onwards, the way the marble came, or back to where it came from.
   * Onwards, the ribbon goes on past the opening with its front bare.
   */
  onwards?: boolean;
  /** Centimetres of ribbon before the opening, and after it when going onwards. Defaults to 3 and 4. */
  before?: number;
  after?: number;
  /** Length of the opening in the edge. Defaults to 2.6. */
  opening?: number;
  rim?: number;
  /** Height of the tray's wall over the front. Defaults to 0.35. */
  stop?: number;
}

/**
 * A flip around a ribbon's edge. For a stretch the edge drops away on both faces, over a
 * tray slung beneath from the other edge like a stirrup. The marble is tipped out sideways
 * into it and rolls back beneath the ribbon. Then the maze ball is turned over about the
 * tray's length, tipping the marble against the tray's high side, and it drops on to the back.
 *
 * - Space: `before` + `opening`, and + `after` onwards; the ribbon's width + 1.7 cm on
 *   the open side and 0.6 cm on the other; from 1.4 cm over the front to 2.1 cm beneath the
 *   back at the tray, and 1.4 cm elsewhere.
 * - Entered along `start`. Left at `end`, on the back and upside down: at `start` heading
 *   the other way, or at the ribbon's far end heading onwards.
 * - Harder: a shorter `opening`, a lower `stop`, lower edges. A marble that rolls past the
 *   opening finds bare ribbon, or its end.
 */
export function edgeFlip(start: Station, options: EdgeFlip): Built {
  const { name, color, side, onwards = true, before = 3, after = 4, opening = 2.6, rim = 0.35, stop = 0.35 } = options;
  const { ahead, up, right } = frameOf(start);
  const sign = side === "right" ? 1 : -1;
  const open: Edges = side === "right" ? [rim, 0] : [0, rim];
  const at = (x: number, rims: Edges): Station => ({
    ...start,
    at: add(start.at, scale(ahead, x)),
    heading: ahead,
    up,
    rim,
    rims,
    back: rims,
  });
  const whole: Edges = [rim, rim];
  const middle = before + opening / 2;
  const half = start.width / 2;
  const shoulder = 0.6;
  const run: Section = {
    name,
    color,
    steps: Math.max(1, Math.round(before / 3)),
    stations: [start, at(before - shoulder, whole), at(before, open)],
  };
  const gap: Section = {
    name: `${name} opening`,
    color,
    steps: 1,
    stations: [at(before, open), at(before + opening, open)],
  };
  // It faces out over the open edge, so its right is behind the marble or ahead of it.
  const out: Frame = {
    at: add(start.at, add(scale(ahead, middle), scale(right, sign * half))),
    ahead: scale(right, sign),
    up,
    right: cross(scale(right, sign), up),
  };
  // Of the tray's sides, the one that the marble leaves by, once it is on the back, is low.
  const exit = scale(ahead, onwards ? 1 : -1);
  const low = 0.32;
  // Its floor runs the other way from how it faces, so its left is this frame's right.
  const rims: Edges = dot(out.right, exit) > 0 ? [low, 0.55] : [0.55, low];
  const catcher: Section = {
    name: `${name} tray`,
    color: color === "marigold" ? "teal" : "marigold",
    steps: 1,
    stations: tray(out, { stop, under: start.width - 0.1, width: opening - 0.2, rims, lip: 0.6 }),
    supports: [strap({ ...out, right: scale(out.ahead, -1), ahead: out.right }, 0, start.width)],
  };
  const beyond: Section = {
    name: `${name} beyond`,
    color,
    steps: 0,
    stations: [at(before + opening, open), at(before + opening + shoulder, whole), at(before + opening + after, whole)],
  };
  const stepsBack = Math.max(1, Math.round((onwards ? after : before) / 3));
  const backs = [
    backOf(gap, { name: `${name} back`, steps: 1, backwards: !onwards }),
    backOf(onwards ? beyond : run, { name: `${name} back`, steps: stepsBack, backwards: !onwards }),
  ];
  return {
    sections: [run, gap, ...(onwards ? [beyond] : []), catcher, ...backs],
    end: backs[1]!.stations.at(-1)!,
  };
}

/** Apart, in centimetres, are the stations of a twisting ribbon: so near that they alone shape it. */
const CLOSE = 0.18;
/** The share of a twist's length in which it gathers pace, and as much again in which it loses it. */
const GATHER = 0.2;

/** How far a twist has come by some share of its length, turning evenly but for its ends, and how fast it turns there. */
function turnedBy(share: number): { turned: number; rate: number } {
  const evenly = 1 / (1 - GATHER);
  if (share < GATHER) return { turned: (evenly * share * share) / (2 * GATHER), rate: (evenly * share) / GATHER };
  if (share <= 1 - GATHER) return { turned: evenly * (share - GATHER / 2), rate: evenly };
  const { turned, rate } = turnedBy(1 - share);
  return { turned: 1 - turned, rate };
}

/**
 * Ribbon that twists by some degrees, right-handed about the way it goes, while its edges
 * go over to others. It winds around the line of the marble's centre, which stays straight:
 * twisted about its own middle, it would throw the marble to the side.
 */
function twisting(start: Station, long: number, degrees: number, edges: Edges, { back, width = start.width }: { back?: Edges; width?: number } = {}): Station[] {
  const { ahead, up } = frameOf(start);
  const own = edgesOf(start);
  const count = Math.round(long / CLOSE);
  return Array.from({ length: count + 1 }, (_, i): Station => {
    const share = i / count;
    const eased = 3 * share ** 2 - 2 * share ** 3;
    const mix = (a: Edges, b: Edges): Edges => [a[0] + (b[0] - a[0]) * eased, a[1] + (b[1] - a[1]) * eased];
    if (i === 0) return start;
    const { turned, rate } = turnedBy(share);
    const facing = rotate(fromRotationVector(scale(ahead, turned * degrees * DEGREE)), up);
    const turning = scale(cross(ahead, facing), (rate * degrees * DEGREE) / long);
    return {
      ...start,
      at: add(start.at, add(scale(ahead, share * long), scale(subtract(up, facing), MARBLE_RADIUS))),
      heading: subtract(ahead, scale(turning, MARBLE_RADIUS)),
      up: facing,
      width: start.width + (width - start.width) * eased,
      rims: mix(own, edges),
      // Edges below nothing are those of a plain underside, which follows the running surface.
      ...(back && { back: mix(start.back ?? [-own[0], -own[1]], back) }),
    };
  });
}

export interface WallRun extends Look {
  /** Which of the marble's sides the one edge is on, as it comes. The ribbon stands up on that edge. */
  side: "left" | "right";
  /** Centimetres along the wall, before 1.5 to leave it. Defaults to 7. */
  length?: number;
  /** Centimetres in which it rises from the ribbon before it. Defaults to 4.5. */
  rise?: number;
  steps?: number;
  /** Height of the one edge. Defaults to 0.6. */
  ledge?: number;
  /** Degrees by which the wall leans over from the ribbon before it. Defaults to 90. */
  lean?: number;
  /** Degrees by which it curves along its length, away from the edge if above 0. Defaults to none. */
  bend?: number;
}

/**
 * A run along a wall that has one edge. The ribbon banks over until it stands on its side,
 * while its upper edge fades away. The marble runs along the wall, kept in the corner over
 * the ledge by leaning the maze ball that way, and nothing stops it on the other side.
 *
 * - Space: `rise` + `length` + 1.5 cm along, 1.4 cm over the running surface, and 0.3 cm
 *   beneath. The marble's own line stays straight, unless it bends: the wall stands beside it.
 * - Entered along `start`. Left at `end`, still standing up, with both edges back.
 * - Harder: a lower `ledge`, a narrower ribbon, a shorter `rise`, more `length`, or a `bend`,
 *   which above 0 presses the marble into the corner and below 0 flings it off the open side.
 */
export function wallRun(start: Station, options: WallRun): Built {
  const { name, color, side, length: long = 7, rise = 4.5, steps = 5, ledge = 0.6, lean = 90, bend = 0 } = options;
  const sign = side === "right" ? 1 : -1;
  const one: Edges = sign > 0 ? [0, ledge] : [ledge, 0];
  const up = twisting(start, rise, sign * lean, one);
  const wall = up.at(-1)!;
  const { ahead, right } = frameOf(wall);
  const away = scale(right, -sign);
  /** Along the arc that the wall bends in, in its own plane. */
  const onWall = (x: number, rims: Edges): Station => {
    const turn = (bend * DEGREE) / long;
    const angle = turn * x;
    const [forward, aside] = turn === 0 ? [x, 0] : [Math.sin(angle) / turn, (1 - Math.cos(angle)) / turn];
    return {
      ...wall,
      at: add(wall.at, add(scale(ahead, forward), scale(away, aside))),
      heading: add(scale(ahead, Math.cos(angle)), scale(away, Math.sin(angle))),
      rims,
    };
  };
  const pieces = Math.max(1, Math.round(long / 3.5));
  const end = onWall(long + 1.5, [0.35, 0.35]);
  const along = Array.from({ length: pieces }, (_, i) => onWall(((i + 1) * long) / pieces, one));
  return { sections: [{ name, color, steps, stations: [...up, ...along, end] }], end };
}

export interface Twist extends Look {
  /** Which way the ribbon turns over, as the marble goes. */
  way: "left" | "right";
  /** Centimetres in which to turn over. Defaults to 9. */
  length?: number;
  /** Degrees to turn by. Defaults to 180. */
  by?: number;
  steps?: number;
  /** Heights of its edges, on both faces. Defaults to 0.45. */
  rim?: number;
  /** What the ribbon narrows or widens to. Defaults to 1.5: the wider, the further a marble strays. */
  width?: number;
}

/**
 * A ribbon that twists about its own length from upright to upside down. The marble stays
 * on the one face throughout, so the maze ball must be rolled over at the pace it runs. Off
 * the middle a twisting ribbon also slopes along, so a marble that strays runs away or back.
 *
 * - Space: `length` along, and all around the line of the marble's centre 1.3 cm, or for a
 *   ribbon wider than 2 cm half its width + 0.3.
 * - Entered along `start`. Left at `end`, upside down and 1 cm over the way it came: the
 *   marble goes straight ahead.
 * - Harder: a shorter `length`, for the maze ball must then turn faster, a lower `rim` or a
 *   wider ribbon. At 9 cm and 6 cm/s it asks for up to 150 degrees a second.
 */
export function twist(start: Station, options: Twist): Built {
  const { name, color, way, length: long = 9, by = 180, steps = 3, rim = 0.45, width = 1.5 } = options;
  const edges: Edges = [rim, rim];
  const stations = twisting(start, long, way === "right" ? by : -by, edges, { back: edges, width });
  return { sections: [{ name, color, steps, stations }], end: stations.at(-1)! };
}

const FOOT = { width: 0.88, rim: 0.1, thickness: 0.36 };

/**
 * Holds up two-faced ribbon and leaves both its faces clear: a strut that goes straight out
 * from the middle of one edge and bends away to stand on the shell, with a clip on each edge.
 * It needs a finger's width beside the ribbon, and 0.5 cm to either side of its own line.
 */
export function strut(on: Station, side: "left" | "right", towards: Vec3): Support {
  const { up, right, ahead, at } = frameOf(on);
  const out = scale(right, side === "right" ? 1 : -1);
  const foot = unit(towards);
  const planted = scale(foot, SHELL_RADIUS + 0.02);
  const deep = (on.thickness ?? THICKNESS) / 2;
  const root = subtract(at, scale(up, deep - 0.08));
  const clear = add(root, scale(out, on.width / 2 + 0.55));
  const settled = subtract(up, scale(foot, dot(up, foot)));
  return {
    grips: on,
    stands: true,
    sunk: 0.4 * on.width,
    stations: [
      { at: root, heading: out, up, width: 0.8, rim: 0.03, thickness: 0.17 },
      { at: clear, heading: add(scale(out, 1.2), unit(subtract(planted, clear))), up, width: 0.62, rim: 0.05, thickness: 0.26 },
      { at: planted, heading: foot, up: length(settled) > 0.2 ? settled : subtract(ahead, scale(foot, dot(ahead, foot))), ...FOOT },
    ],
  };
}
