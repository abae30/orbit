import { connectInput, connectReset } from "./input";
import { type Motion, followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { createPerspective } from "./input/perspective";
import { type Held, createView } from "./rendering";
import { FULL_QUALITY } from "./rendering/quality";
import { createResetIcon } from "./reset-icon";
import { type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, rotate, scale } from "./simulation/vector";
import { firstTrack } from "./track/first-track";

/**
 * How far the maze ball turns on the screen for each turn of the phone. The
 * phone carries the screen around too, so in the room it turns by one more.
 * Try others by adding, say, ?turn=1.5 to the address.
 */
const TURN = Number(new URLSearchParams(location.search).get("turn") ?? 1);

async function start() {
  const view = createView(firstTrack);
  const simulation = await createSimulation({ track: firstTrack });
  const handheld = mayHaveMotion();
  // A rough setting for phones until quality adjusts itself (ticket 10).
  if (handheld) {
    view.setQuality({ ...FULL_QUALITY, reflectionInterval: 3, transmissionScale: 0.5, shadowSamples: 12, maxPixelRatio: 2 });
  }

  let motion: Motion | null = null;
  const perspective = createPerspective();
  const pageAngle = () => (motion ? (screen.orientation?.angle ?? 0) : 0);
  const held = (): Held | undefined => motion ? { up: motion.up, pageAngle: pageAngle(), orbit: perspective.orbit() } : undefined;
  /** From the page's axes to the phone's, which differ once the browser turns the page. */
  const toPhone = (v: Vec3) =>
    rotate(fromRotationVector({ x: 0, y: 0, z: (-pageAngle() * Math.PI) / 180 }), v);

  connectInput(
    view.canvas,
    { turn: (by) => simulation.turn(toPhone(by)), shake: (push) => simulation.shake(toPhone(push)) },
    view,
    () => {
      if (!motion) return null;
      const { up } = motion;
      return (right, down, turned) => {
        // Screen y points down.
        const drag = toPhone({ x: right, y: -down, z: 0 });
        perspective.look(drag.x, -drag.y, up);
        perspective.roll(turned);
      };
    },
  );
  const resetIcon = createResetIcon();
  connectReset(window, resetIcon, {
    reset() {
      perspective.reset();
      simulation.reset(motion?.up);
    },
  });

  let last = performance.now();
  view.draw(simulation.state(), 0);
  // Nothing is on the page until the maze ball has been drawn once.
  document.body.append(view.canvas, resetIcon);
  if (handheld) document.body.append(createStartButton());
  const report = new URLSearchParams(location.search).has("debug") ? createReport() : null;

  function createStartButton() {
    const button = document.createElement("button");
    button.className = "start";
    button.textContent = "Tap to start";
    button.addEventListener("click", () => {
      button.remove();
      let upBefore: Vec3 | null = null;
      // Both need the tap itself, so neither may wait for the other.
      const following = followMotion((next) => {
        const first = !motion;
        motion = next;
        simulation.pull(perspective.pull(next.pull, next.up));
        if (first) simulation.reset(next.up);
      }, (rotation) => {
        if (!motion) return;
        simulation.turn(perspective.turn(scale(rotation, TURN), upBefore ?? motion.up, motion.up));
        upBefore = motion.up;
      });
      void holdPortrait();
      void following;
    });
    return button;
  }

  requestAnimationFrame(function frame(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    simulation.advance(elapsed);
    view.draw(simulation.state(), elapsed, held());
    report?.(elapsed, motion, simulation.state().progress.status, simulation.state().progress.step);
    requestAnimationFrame(frame);
  });
}

/** Figures for tuning on a real phone, shown when the address ends in ?debug. */
function createReport() {
  const box = document.createElement("pre");
  box.className = "report";
  document.body.append(box);
  let frames = 0;
  let seconds = 0;
  let slowest = 0;
  return (elapsed: number, motion: Motion | null, status: string, step: number) => {
    frames++;
    seconds += elapsed;
    slowest = Math.max(slowest, elapsed);
    if (seconds < 0.5) return;
    const show = (v: Vec3) => [v.x, v.y, v.z].map((n) => n.toFixed(2)).join(" ");
    box.textContent = [
      `${Math.round(frames / seconds)} fps, slowest ${Math.round(slowest * 1000)} ms`,
      `secure ${isSecureContext}, page angle ${screen.orientation?.angle ?? "?"}`,
      motion ? `up ${show(motion.up)}` : "no motion readings",
      `${status}, step ${step}`,
    ].join("\n");
    frames = seconds = slowest = 0;
  };
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement("p");
  message.textContent = "Sorry, this browser can’t show the Maze Ball.";
  document.body.replaceChildren(message);
});
