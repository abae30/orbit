import type { Simulation } from "../simulation";
import { createShakeDetector } from "./shaking";

/** Drags that begin beyond this share of the shell's radius Twist it. */
const EDGE = 0.85;

/** Screen pixels, x right and y down. */
interface Point {
  x: number;
  y: number;
}

/**
 * Turns pointer drags on `surface` into commands. `shellRadius` gives the
 * shell's present size in pixels, so it keeps up with the pointer; the shell is
 * always in the middle of the surface.
 */
export function connectInput(
  surface: HTMLElement,
  commands: Pick<Simulation, "turn" | "shake">,
  shellRadius: () => number,
): void {
  /** Where each finger or mouse holding the maze ball is: two at most. */
  const held = new Map<number, Point>();
  let drag: OneFingerDrag | null = null;

  /** A lone pointer starts afresh whenever another joins or leaves it. */
  function regrip(time: number) {
    const [only, second] = held.values();
    drag = only && !second ? beginDrag(only, time) : null;
  }

  function beginDrag(at: Point, time: number): OneFingerDrag {
    return {
      twists: length(fromCentre(at)) > EDGE * shellRadius(),
      noticeShake: createShakeDetector(time),
    };
  }

  function fromCentre(point: Point): Point {
    return { x: point.x - surface.clientWidth / 2, y: point.y - surface.clientHeight / 2 };
  }

  function moveOne({ twists, noticeShake }: OneFingerDrag, from: Point, to: Point, time: number) {
    const radius = shellRadius();
    const right = (to.x - from.x) / radius;
    const down = (to.y - from.y) / radius;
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
    commands.turn({ x: 0, y: 0, z: angleBetween(before, after) });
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
