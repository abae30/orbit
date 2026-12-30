import type { View } from "../rendering";
import type { Simulation } from "../simulation";
import { createShakeDetector } from "./shaking";

/** Drags that begin beyond this share of the shell's radius Twist it. */
const EDGE = 0.85;
/** How fast scrolling zooms, per pixel scrolled. About one tenth for a notch of a mouse wheel. */
const SCROLL_ZOOM = 0.001;
/** The same for a trackpad pinch, whose movements are reported as far smaller. */
const PINCH_ZOOM = 0.01;
/** Pixels in each unit a wheel may count in: pixels, lines and pages. */
const WHEEL_UNITS = [1, 33, 800];
/** Fingers nearer than this many pixels are taken to be this far apart, so none can throw the zoom. */
const CLOSEST_FINGERS = 30;

/** Screen pixels, x right and y down. */
interface Point {
  x: number;
  y: number;
}

/**
 * Turns pointer drags on `surface` into commands, and scrolling and pinching
 * into zoom. The view gives the shell's present size in pixels, so it keeps up
 * with the pointer; the shell is always in the middle of the surface.
 */
export function connectInput(
  surface: HTMLElement,
  commands: Pick<Simulation, "turn" | "shake">,
  view: Pick<View, "shellRadius" | "zoom"> & Partial<Pick<View, "shellCentre">>,
  /**
   * While this gives a function, fingers only move the viewpoint: it gets each
   * drag in shell radii, and how far two fingers twisted in radians anticlockwise.
   * Nothing here then turns or shakes the maze ball.
   */
  looking: () => ((right: number, down: number, turned: number) => void) | null = () => null,
): void {
  /** Where each finger or mouse holding the maze ball is: two at most. */
  const held = new Map<number, Point>();
  let drag: OneFingerDrag | null = null;
  let pair: ReturnType<typeof createPairReader> | null = null;

  /** A lone pointer starts afresh whenever another joins or leaves it. */
  function regrip(time: number) {
    const [only, second] = held.values();
    drag = only && !second ? beginDrag(only, time) : null;
    pair = second ? createPairReader(held) : null;
  }

  function beginDrag(at: Point, time: number): OneFingerDrag {
    return {
      twists: length(fromCentre(at)) > EDGE * view.shellRadius(),
      noticeShake: createShakeDetector(time),
    };
  }

  function fromCentre(point: Point): Point {
    const { x, y } = view.shellCentre?.() ?? { x: 0, y: 0 };
    return { x: point.x - surface.clientWidth / 2 - x, y: point.y - surface.clientHeight / 2 - y };
  }

  function moveOne({ twists, noticeShake }: OneFingerDrag, from: Point, to: Point, time: number) {
    const radius = view.shellRadius();
    const right = (to.x - from.x) / radius;
    const down = (to.y - from.y) / radius;
    const look = looking();
    if (look) return look(right, down, 0);
    if (twists) {
      const before = fromCentre(from);
      const after = fromCentre(to);
      // Near the centre a tiny movement is a huge angle, so the grip fades there.
      const lever = Math.min(length(before), length(after)) / (radius / 2);
      commands.turn({ x: 0, y: 0, z: angleBetween(before, after) * Math.min(1, lever * lever) });
    } else {
      // Dragging right turns about the upward axis; dragging down tips the top forward.
      commands.turn({ x: down, y: right, z: 0 });
    }
    const push = noticeShake({ x: right, y: -down }, time);
    if (push) commands.shake({ ...push, z: 0 });
  }

  /** `before` and `after` run from one finger to the other. */
  function moveTwo(before: Point, after: Point) {
    const look = looking();
    if (look && pair) {
      const { right, down, turned } = pair(held, angleBetween(before, after));
      look(right / view.shellRadius(), down / view.shellRadius(), turned);
    } else if (!look) commands.turn({ x: 0, y: 0, z: angleBetween(before, after) });
    view.zoom(
      Math.max(CLOSEST_FINGERS, length(after)) / Math.max(CLOSEST_FINGERS, length(before)),
    );
  }

  surface.addEventListener("pointerdown", (event) => {
    if (held.size === 2 || event.button !== 0) return;
    // Capture keeps the drag alive once the pointer leaves the shell or window.
    surface.setPointerCapture(event.pointerId);
    held.set(event.pointerId, { x: event.clientX, y: event.clientY });
    regrip(event.timeStamp / 1000);
  });

  surface.addEventListener("pointermove", (event) => {
    const from = held.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    const other = [...held].find(([pointer]) => pointer !== event.pointerId)?.[1];
    held.set(event.pointerId, to);
    if (other) moveTwo(between(other, from), between(other, to));
    else if (drag) moveOne(drag, from, to, event.timeStamp / 1000);
  });

  // Fires after a release, a cancelled touch, or anything else that ends the drag.
  surface.addEventListener("lostpointercapture", (event) => {
    if (held.delete(event.pointerId)) regrip(event.timeStamp / 1000);
  });

  // Listeners must say they are not passive to stop the browser zooming the page itself.
  const active = { passive: false };

  surface.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const scrolled = event.deltaY * (WHEEL_UNITS[event.deltaMode] ?? 1);
      // Browsers report a trackpad pinch as a wheel with ctrl held.
      view.zoom(Math.exp(-scrolled * (event.ctrlKey ? PINCH_ZOOM : SCROLL_ZOOM)));
    },
    active,
  );

  // Safari alone reports a trackpad pinch this way, as the scale since it began.
  let pinched = 1;
  const pinch = (event: Event) => {
    event.preventDefault();
    const { scale } = event as Event & { scale: number };
    // On a touchscreen it does so on top of the pointer events, which already zoom.
    if (event.type === "gesturechange" && held.size === 0) view.zoom(scale / pinched);
    pinched = scale;
  };
  surface.addEventListener("gesturestart", pinch, active);
  surface.addEventListener("gesturechange", pinch, active);
}

/** Resets when `icon` is pressed, or R is typed anywhere on `page`. */
export function connectReset(
  page: EventTarget,
  icon: EventTarget,
  commands: Pick<Simulation, "reset">,
): void {
  icon.addEventListener("click", () => commands.reset());
  page.addEventListener("keydown", (event) => {
    const { key, repeat, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
    // With a modifier it belongs to the browser: Cmd+R and Ctrl+R reload.
    if (key.toLowerCase() !== "r" || repeat || ctrlKey || metaKey || altKey) return;
    commands.reset();
  });
}

/** Two fingers must twist by this much, in radians, before it counts, so that a pinch stays level. */
const TWIST_BEGINS = (5 * Math.PI) / 180;

/**
 * Tells a twist of two fingers from a drag with both. Only movement they share
 * is a drag: when one holds still and the other swings around it, or they go
 * opposite ways, there is none.
 */
function createPairReader(start: ReadonlyMap<number, Point>) {
  const from = new Map(start);
  let dragged: Point = { x: 0, y: 0 };
  let twist = 0;
  let twisting = false;
  return (now: ReadonlyMap<number, Point>, turned: number) => {
    const [a, b] = [...now].map(([finger, at]) => between(from.get(finger) ?? at, at));
    const both = { x: shared(a!.x, b!.x), y: shared(a!.y, b!.y) };
    const right = both.x - dragged.x;
    const down = both.y - dragged.y;
    dragged = both;
    twist += turned;
    if (twisting) return { right, down, turned };
    twisting = Math.abs(twist) > TWIST_BEGINS;
    return { right, down, turned: 0 };
  };
}

/** The part of two movements along a line that both of them make. */
function shared(a: number, b: number): number {
  return a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0;
}

interface OneFingerDrag {
  /** Decided where the drag begins, so crossing the edge never changes it. */
  twists: boolean;
  noticeShake: ReturnType<typeof createShakeDetector>;
}

function between(from: Point, to: Point): Point {
  return { x: to.x - from.x, y: to.y - from.y };
}

function length(p: Point): number {
  return Math.hypot(p.x, p.y);
}

/** The angle from `a` to `b` as the viewer sees it, anticlockwise positive. */
function angleBetween(a: Point, b: Point): number {
  // Screen y points down, which flips the usual sign.
  return -Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
}
