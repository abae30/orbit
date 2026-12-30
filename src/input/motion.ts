import type { Quat, Vec3 } from "../simulation";
import { conjugate, dot, fromRotationVector, length, multiply, rotate, scale, toRotationVector } from "../simulation/vector";

/** Standard gravity in the sensor's units, metres per second squared. */
const G = 9.81;
/** Jolts gentler than this, in cm/s², are only a trembling hand and noise. */
const TREMBLE = 80;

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

/**
 * Tells how far the phone has turned since the last reading, as a rotation
 * vector in the screen's axes as it was first held. Bringing the phone back to
 * how it was held adds up to no turn at all.
 */
export function createTurnReader() {
  let first: Quat | null = null;
  let last: Quat | null = null;
  let paused = false;
  return {
    turn(pose: Quat): Vec3 {
      first ??= pose;
      if (paused && last) first = multiply(multiply(pose, conjugate(last)), first);
      if (paused) last = pose;
      paused = false;
      const turned = toRotationVector(multiply(pose, conjugate(last ?? pose)));
      last = pose;
      return rotate(conjugate(first), turned);
    },
    /** Take the way the phone is held now as the one that is level. */
    level() {
      first = last;
    },
    /**
     * Leave out however the phone is moved until the next reading. Play goes on
     * from there as if the phone, and the way that is level, had been carried along.
     */
    pause() {
      paused = true;
    },
  };
}

/**
 * Reads how the phone is jolted. Browsers disagree on the sign of the
 * acceleration they report, so it is settled by comparing it with the
 * orientation angles, on which they agree.
 */
export function createJoltReader() {
  let up: Vec3 | null = null;
  let sign = 0;
  return {
    orientation(beta: number, gamma: number) {
      up = upFromAngles(beta, gamma);
    },
    /**
     * What anything loose in the phone feels beyond gravity, in cm/s² and the
     * phone's axes. `reading` includes gravity, in m/s². Null until it is clear.
     */
    acceleration(reading: Vec3): Vec3 | null {
      if (!up) return null;
      if (sign === 0) {
        const along = dot(reading, up);
        if (Math.abs(along) < G / 2) return null;
        sign = Math.sign(along);
      }
      // The phone is held up against gravity, so what is loose in it is pulled the other way.
      const jolt = {
        x: 100 * (G * up.x - sign * reading.x),
        y: 100 * (G * up.y - sign * reading.y),
        z: 100 * (G * up.z - sign * reading.z),
      };
      return length(jolt) < TREMBLE ? { x: 0, y: 0, z: 0 } : jolt;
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
  jolted: (jolt: Vec3) => void,
  posed: (pose: Quat) => void,
): Promise<boolean> {
  const kinds = [DeviceMotionEvent, DeviceOrientationEvent] as unknown as Asks[];
  try {
    const answers = await Promise.all(kinds.map((kind) => kind.requestPermission?.() ?? "granted"));
    if (answers.some((answer) => answer !== "granted")) return false;
  } catch {
    return false;
  }
  const reader = createJoltReader();
  return new Promise((resolve) => {
    const tooLate = setTimeout(() => resolve(false), 2000);
    addEventListener("deviceorientation", ({ alpha, beta, gamma }) => {
      if (beta === null || gamma === null) return;
      reader.orientation(beta, gamma);
      posed(poseFromAngles(alpha ?? 0, beta, gamma));
      clearTimeout(tooLate);
      resolve(true);
    });
    addEventListener("devicemotion", ({ accelerationIncludingGravity: a }) => {
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const jolt = reader.acceleration({ x: a.x, y: a.y, z: a.z });
      if (jolt) jolted(jolt);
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
