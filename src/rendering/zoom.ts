/** Smallest and largest sizes, as multiples of the opening view. Close up, the picture follows the marble. */
const SMALLEST = 0.5;
const LARGEST = 3.5;
/** Seconds in which most of a change happens, so notches of a wheel do not jump. */
const EASE = 0.05;

/** How large the maze ball is drawn, following what the player asks for. */
export function createZoom() {
  let wanted = 1;
  let size = 1;
  return {
    /** Ask for a view this many times larger. */
    by(factor: number) {
      wanted = Math.min(LARGEST, Math.max(SMALLEST, wanted * factor));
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
