/** All speeds here are in shell radii per second, so they suit any screen. */
/** Both strokes of a reversal must be at least this quick to count as a shake. */
const QUICK = 3;
/** A stroke is forgotten after this long, in seconds, so a pause is not a shake. */
const MEMORY = 0.15;
/** Speed is judged over at least this long, to smooth out uneven events. */
const SAMPLE = 0.015;
/** Centimetres of shift for each unit of speed reversed. */
const STRENGTH = 0.07;

interface Movement {
  x: number;
  y: number;
}

/**
 * Notices quick reversals in one drag. Feed it every movement, in shell radii,
 * with the time in seconds; it answers with a push in centimetres along the new
 * stroke whenever the drag has just doubled back quickly, and null otherwise.
 */
export function createShakeDetector(start: number) {
  let strokes: (Movement & { time: number })[] = [];
  let pending: Movement = { x: 0, y: 0 };
  let since = start;

  return (movement: Movement, time: number): Movement | null => {
    pending = { x: pending.x + movement.x, y: pending.y + movement.y };
    const elapsed = time - since;
    if (elapsed < SAMPLE) return null;
    const velocity = { x: pending.x / elapsed, y: pending.y / elapsed };
    pending = { x: 0, y: 0 };
    since = time;

    strokes = strokes.filter((stroke) => time - stroke.time < MEMORY);
    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed >= QUICK) {
      const along = { x: velocity.x / speed, y: velocity.y / speed };
      const against = Math.max(0, ...strokes.map((s) => -(s.x * along.x + s.y * along.y)));
      if (against >= QUICK) {
        strokes = [{ ...velocity, time }];
        const push = (speed + against) * STRENGTH;
        return { x: along.x * push, y: along.y * push };
      }
    }
    strokes.push({ ...velocity, time });
    return null;
  };
}
