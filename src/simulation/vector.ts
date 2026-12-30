export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Where something is and how it is turned. */
export interface Pose {
  position: Vec3;
  orientation: Quat;
}

export const IDENTITY: Readonly<Quat> = { x: 0, y: 0, z: 0, w: 1 };

export function length(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale(v: Vec3, by: number): Vec3 {
  return { x: v.x * by, y: v.y * by, z: v.z * by };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function unit(v: Vec3): Vec3 {
  return scale(v, 1 / length(v));
}

export function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

export function conjugate(q: Quat): Quat {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

/** The rotation that applies `b` first, then `a`. */
export function multiply(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function normalize(q: Quat): Quat {
  const n = Math.hypot(q.x, q.y, q.z, q.w);
  return { x: q.x / n, y: q.y / n, z: q.z / n, w: q.w / n };
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const r = multiply(multiply(q, { ...v, w: 0 }), conjugate(q));
  return { x: r.x, y: r.y, z: r.z };
}

/** Where a point given in screen axes, or any other outer ones, sits as seen from a pose. */
export function seenFrom(pose: Pose, point: Vec3): Vec3 {
  return rotate(conjugate(pose.orientation), subtract(point, pose.position));
}

/** Rotation whose axis is the vector's direction and whose angle is its length. */
export function fromRotationVector(v: Vec3): Quat {
  const angle = length(v);
  const s = angle < 1e-9 ? 0.5 : Math.sin(angle / 2) / angle;
  return { x: v.x * s, y: v.y * s, z: v.z * s, w: Math.cos(angle / 2) };
}

/** Inverse of `fromRotationVector`, choosing the shorter way round. */
export function toRotationVector(q: Quat): Vec3 {
  const sign = q.w < 0 ? -1 : 1;
  const sinHalf = Math.hypot(q.x, q.y, q.z);
  const s = sinHalf < 1e-9 ? 2 * sign : (sign * 2 * Math.atan2(sinHalf, Math.abs(q.w))) / sinHalf;
  return { x: q.x * s, y: q.y * s, z: q.z * s };
}

/** Shortest arc interpolation. */
export function slerp(a: Quat, b: Quat, t: number): Quat {
  const step = toRotationVector(multiply(b, conjugate(a)));
  return normalize(
    multiply(fromRotationVector({ x: step.x * t, y: step.y * t, z: step.z * t }), a),
  );
}

/** Rotation taking the up direction (+y) to the unit vector `n`. */
export function fromUpTo(n: Vec3): Quat {
  if (n.y < -0.999999) return { x: 1, y: 0, z: 0, w: 0 };
  return normalize({ x: n.z, y: 0, z: -n.x, w: 1 + n.y });
}
