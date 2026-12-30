import type { Quat, Vec3 } from "../simulation";
import { conjugate, dot, fromRotationVector, length, multiply, scale, toRotationVector } from "../simulation/vector";

/** Standard gravity in the sensor's units, metres per second squared. */
const G = 9.81;
/** Seconds over which the steady direction of "up" is judged, so that shaking barely sways it. */
const STEADY = 0.12;

/** What the phone's motion means, in the phone's own axes: x right, y to its top, z out of the screen. */
export interface Motion {
  /** The acceleration anything loose in the phone feels, gravity included, in cm/s². */
  pull: Vec3;
  /** Which way is up in the room. A unit vector. */
  up: Vec3;
}

/** Up in the phone's axes, from the angles in degrees that `deviceorientation` reports. */
export function upFromAngles(beta: number, gamma: number): Vec3 {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  return { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) };
}

/** How the phone is turned in the room, from all three angles in degrees that `deviceorientation` reports. */
export function poseFromAngles(alpha: number, beta: number, gamma: number): Quat {
  const about = (x: number, y: number, z: number, degrees: number) =>
    fromRotationVector(scale({ x, y, z }, (degrees * Math.PI) / 180));
  return multiply(multiply(about(0, 0, 1, alpha), about(1, 0, 0, beta)), about(0, 1, 0, gamma));
}

/** Tells how far the phone has turned since the last reading, as a rotation vector in its own axes. */
export function createTurnReader() {
  let last: Quat | null = null;
  return (pose: Quat): Vec3 => {
    const turned = last ? toRotationVector(multiply(conjugate(last), pose)) : { x: 0, y: 0, z: 0 };
    last = pose;
    return turned;
  };
}

/**
 * Reads the phone's sensors. Browsers disagree on the sign of the acceleration
 * they report, so it is settled by comparing it with the orientation angles,
 * on which they agree. Answers null until that is known.
 */
export function createMotionReader() {
  let angled: Vec3 | null = null;
  let sign = 0;
  let up: Vec3 | null = null;
  return {
    orientation(beta: number, gamma: number) {
      angled = upFromAngles(beta, gamma);
    },
    /** `reading` includes gravity, in m/s²; `elapsed` is the seconds since the last. */
    acceleration(reading: Vec3, elapsed: number): Motion | null {
      if (sign === 0) {
        const along = angled ? dot(reading, angled) : 0;
        if (Math.abs(along) < G / 2) return null;
        sign = Math.sign(along);
      }
      const size = length(reading);
      if (size > 0.2 * G) {
        const now = scale(reading, sign / size);
        // A shake is as likely to point one way as the other, so an average outlasts it.
        const share = up ? 1 - Math.exp(-elapsed / STEADY) : 1;
        const from = up ?? now;
        const mixed = {
          x: from.x + (now.x - from.x) * share,
          y: from.y + (now.y - from.y) * share,
          z: from.z + (now.z - from.z) * share,
        };
        if (length(mixed) > 0.05) up = scale(mixed, 1 / length(mixed));
      }
      // The phone is held up against gravity, so what is loose in it is pulled the other way.
      return up && { pull: scale(reading, -100 * sign), up };
    },
  };
}

type Asks = { requestPermission?: () => Promise<string> };

/** Whether this looks like something held in the hand that may have motion sensors. */
export function mayHaveMotion(): boolean {
  return "DeviceMotionEvent" in window && matchMedia("(pointer: coarse)").matches;
}

/**
 * Starts following the phone's motion. Must be called straight from a tap, or
 * iPhones refuse. Resolves to false if the player declines or no readings come.
 */
export async function followMotion(
  moved: (motion: Motion) => void,
  turned: (rotation: Vec3) => void,
): Promise<boolean> {
  const kinds = [DeviceMotionEvent, DeviceOrientationEvent] as unknown as Asks[];
  try {
    const answers = await Promise.all(kinds.map((kind) => kind.requestPermission?.() ?? "granted"));
    if (answers.some((answer) => answer !== "granted")) return false;
  } catch {
    return false;
  }
  const reader = createMotionReader();
  const turnSince = createTurnReader();
  return new Promise((resolve) => {
    const tooLate = setTimeout(() => resolve(false), 2000);
    let last = performance.now();
    addEventListener("deviceorientation", ({ alpha, beta, gamma }) => {
      if (beta === null || gamma === null) return;
      reader.orientation(beta, gamma);
      turned(turnSince(poseFromAngles(alpha ?? 0, beta, gamma)));
    });
    addEventListener("devicemotion", ({ accelerationIncludingGravity: a }) => {
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const now = performance.now();
      const motion = reader.acceleration({ x: a.x, y: a.y, z: a.z }, (now - last) / 1000);
      last = now;
      if (!motion) return;
      moved(motion);
      clearTimeout(tooLate);
      resolve(true);
    });
  });
}

/** Keeps the page upright on the phone where the browser can. Call from a tap. */
export async function holdPortrait(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    await (screen.orientation as unknown as { lock?: (to: string) => Promise<void> }).lock?.("portrait");
  } catch {
    // Not possible here, as on iPhones. The view turns itself back instead.
  }
}
