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
 * The scene's axes in the room: up is the room's up, and the scene faces whoever
 * holds the phone, however far back it is tipped.
 */
function facingHolder(pose: Quat): Quat {
  const up = rotate(conjugate(pose), { x: 0, y: 0, z: 1 });
  const flat = Math.hypot(up.x, up.y);
  const top = flat > 0.2 ? { x: up.x / flat, y: up.y / flat, z: 0 } : { x: 0, y: 1, z: 0 };
  // Towards the holder are both the screen's front and, along the screen, its lower side.
  const front = rotate(pose, { x: -top.x, y: -top.y, z: 1 });
  return multiply(
    fromRotationVector({ x: 0, y: 0, z: Math.atan2(front.x, -front.y) }),
    fromRotationVector({ x: Math.PI / 2, y: 0, z: 0 }),
  );
}

/**
 * Follows the phone as if the maze ball were held in the same hand: it turns in
 * the room by exactly as much as the phone, about the same line. Bringing the
 * phone back to how it was held adds up to no turn at all.
 */
export function createHands() {
  let scene: Quat | null = null;
  let last: Quat | null = null;
  let lean = 0;
  let raised = 0;
  let levelAt = 0;
  let paused = false;
  return {
    /** The turn since the last reading, as a rotation vector in the scene's axes. */
    turn(pose: Quat): Vec3 {
      const before = paused || !last ? pose : last;
      const starting = paused || !scene;
      if (paused || !scene) scene = facingHolder(pose);
      paused = false;
      last = pose;
      const up = rotate(conjugate(pose), { x: 0, y: 0, z: 1 });
      const flat = Math.hypot(up.x, up.y);
      // Tipped on past lying flat, the screen's lower side is up. That is no half turn of the picture.
      const over = up.x * Math.sin(lean) + up.y * Math.cos(lean) < 0 ? -1 : 1;
      const off = Math.atan2(over * up.x, over * up.y) - lean;
      // Lying flat, no side of the screen is up, so the picture stays as it was.
      const sure = Math.min(1, Math.max(0, (flat - 0.2) / 0.4));
      lean += sure * Math.atan2(Math.sin(off), Math.cos(off));
      raised = Math.atan2(over * flat, up.z);
      if (starting) levelAt = raised;
      return rotate(conjugate(scene), toRotationVector(multiply(pose, conjugate(before))));
    },
    /** Radians from the phone's top edge, clockwise, to the side of the screen that is up in the room. */
    lean: () => lean,
    /** Radians by which the back of the phone points further up than when it was level. */
    raised: () => Math.atan2(Math.sin(raised - levelAt), Math.cos(raised - levelAt)),
    /** From the phone's axes to the scene's. */
    toScene: (v: Vec3): Vec3 => (scene && last ? rotate(multiply(conjugate(scene), last), v) : v),
    /** Take the way the phone is held now as the one that is level. */
    level() {
      if (last) scene = facingHolder(last);
      levelAt = raised;
    },
    /** Leave out however the phone is moved until the next reading, and go on from there. */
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
