import type { SimulationState, Vec3 } from "../simulation";
import { conjugate, cross, length, rotate, scale, subtract } from "../simulation/vector";
import { type Track, buildTrack } from "../track";

const LEVEL: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * Tells the turn that would level the track under the marble, as a rotation vector
 * in screen axes. None when there is no track under it, or it is all but a wall.
 */
export function createLeveller(track: Track) {
  const { below } = buildTrack(track.sections);
  return ({ orientation, position: centre, marble, parts }: SimulationState): Vec3 => {
    const spot = below(rotate(conjugate(orientation), subtract(marble.position, centre)), parts);
    if (!spot || spot.gap > 0.6) return LEVEL;
    const up = rotate(orientation, spot.up);
    if (up.y < 0.2) return LEVEL;
    const axis = cross(up, { x: 0, y: 1, z: 0 });
    const size = length(axis);
    return size < 1e-6 ? LEVEL : scale(axis, Math.atan2(size, up.y) / size);
  };
}
