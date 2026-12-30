/** Seconds in which the picture mostly catches up with the marble. */
const EASE = 0.25;
/** Share of the way from the middle to the edge of the window that the marble may roam freely. */
const ROAM = 0.4;
/** Below this size the maze ball stays in the middle; from the next it follows fully. */
const FOLLOWS = { from: 1.15, fully: 1.6 };

interface Point {
  x: number;
  y: number;
}

/**
 * Slides the picture just enough to keep the marble in sight when zoomed in.
 * Everything is in halves of the window, so its edges are at 1 and -1.
 */
export function createFraming() {
  let shift: Point = { x: 0, y: 0 };
  return {
    /** `marble` is where it would be drawn with the maze ball in the middle. */
    follow(marble: Point, size: number, elapsed: number): Point {
      const amount = Math.max(0, Math.min(1, (size - FOLLOWS.from) / (FOLLOWS.fully - FOLLOWS.from)));
      const share = 1 - Math.exp(-elapsed / EASE);
      const ease = (now: number, at: number) => {
        // Only as far as brings the marble back inside, so small movements shift nothing.
        const wanted = Math.max(at - ROAM, Math.min(at + ROAM, now));
        return now + (wanted * amount - now) * share;
      };
      shift = { x: ease(shift.x, marble.x), y: ease(shift.y, marble.y) };
      return shift;
    },
  };
}
