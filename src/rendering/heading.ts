import type { Quat } from "../simulation";
import { rotate } from "../simulation/vector";

/**
 * Tells which way round the vertical the eye looks from, in radians. The studio is
 * lit for a camera in front, so it goes around with the player.
 */
export function createHeading() {
  let heading = 0;
  return (eye: Quat) => {
    const from = rotate(eye, { x: 0, y: 0, z: 1 });
    // From straight above or below there is no telling, so it stays.
    const sure = Math.min(1, Math.max(0, (Math.hypot(from.x, from.z) - 0.15) / 0.2));
    const off = Math.atan2(from.x, from.z) - heading;
    let turn = Math.atan2(Math.sin(off), Math.cos(off));
    // Tipping over the top is no half turn.
    if (Math.abs(turn) > Math.PI / 2) turn -= Math.sign(turn) * Math.PI;
    heading += sure * turn;
    return heading;
  };
}
