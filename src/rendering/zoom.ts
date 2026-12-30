/**
 * Largest size, as a multiple of the opening view. The shell stays centred, so
 * any larger and a marble lying at its bottom would be outside the window, and
 * so would the edge that is dragged to Twist.
 */
const LARGEST = 1.3;
/** Seconds in which most of a change happens, so notches of a wheel do not jump. */
const EASE = 0.05;

/** How large the maze ball is drawn, following what the player asks for. */
export function createZoom() {
  let wanted = 1;
  let size = 1;
  return {
    /** Ask for a view this many times larger. */
    by(factor: number) {
      wanted = Math.min(LARGEST, Math.max(1, wanted * factor));
    },
    /** Move towards what was asked for as seconds pass. */
    ease(elapsed: number) {
      size += (wanted - size) * (1 - Math.exp(-elapsed / EASE));
      if (Math.abs(wanted - size) < 1e-4) size = wanted;
    },
    /** The present size, as a multiple of the opening view. */
    size: () => size,
  };
}
