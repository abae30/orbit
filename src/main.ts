import { connectInput, connectReset } from "./input";
import { createHands, followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { type View, createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { type Progress, type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, rotate, scale } from "./simulation/vector";
import { firstTrack } from "./track/first-track";

/**
 * How far the maze ball turns for each turn of the phone.
 * Try others by adding, say, ?turn=1.5 to the address.
 */
const asked = new URLSearchParams(location.search);
const TURN = Number(asked.get("turn") ?? 1);
/**
 * How much the player's eye goes up and down with the phone. At 1 it is as if the maze
 * ball were held in the same hand, and raising the phone looks up at it. Try ?follow=0.5.
 */
const FOLLOW = Number(asked.get("follow") ?? 1);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

async function start() {
  const view = createView(firstTrack, { level: LEVEL });
  const simulation = await createSimulation({ track: firstTrack });
  const handheld = mayHaveMotion();

  /** Whether the phone's motion is what turns the maze ball. */
  let moving = false;
  const hands = createHands();
  /**
   * Degrees by which the page is turned from upright in the room, so that the
   * picture can be turned back and down is always towards the floor.
   */
  const pageAngle = () =>
    moving ? (screen.orientation?.angle ?? 0) - (hands.lean() * 180) / Math.PI : 0;
  const raised = () => (moving ? FOLLOW * hands.raised() : 0);
  /** From the page's axes to the scene's. */
  const toScene = (v: Vec3) =>
    rotate(
      fromRotationVector({ x: raised(), y: 0, z: 0 }),
      rotate(fromRotationVector({ x: 0, y: 0, z: (-pageAngle() * Math.PI) / 180 }), v),
    );

  connectInput(
    view.canvas,
    { turn: (by) => simulation.turn(toScene(by)), shake: (push) => simulation.shake(toScene(push)) },
    view,
  );
  const resetIcon = createResetIcon();
  connectReset(window, resetIcon, {
    reset() {
      hands.level();
      simulation.reset();
      view.clearConfetti();
    },
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hands.pause();
  });

  // Nothing shows until the maze ball has been drawn once, but the canvas must be
  // on the page to have its size.
  view.canvas.style.visibility = "hidden";
  document.body.replaceChildren(view.canvas);
  view.draw(simulation.state(), 0);
  view.canvas.style.visibility = "";
  document.body.append(resetIcon);
  let last = performance.now();
  if (handheld) document.body.append(createStartButton());
  // To see the confetti without finishing, add ?confetti to the address.
  if (asked.has("confetti")) setTimeout(view.celebrate, 1000);
  const report = asked.has("debug") ? createReport(view) : null;

  function createStartButton() {
    const button = document.createElement("button");
    button.className = "start";
    button.textContent = "Tap to start";
    button.addEventListener("click", () => {
      button.remove();
      // Both need the tap itself, so neither may wait for the other.
      const following = followMotion(
        (jolt) => {
          const { x, y, z } = hands.toScene(jolt);
          simulation.pull({ x, y: y - 981, z });
        },
        (pose) => {
          // Some phones go on sending readings to a page that is out of sight.
          if (document.hidden) return;
          moving = true;
          simulation.turn(scale(hands.turn(pose), TURN));
        },
      );
      void holdPortrait();
      void following;
    });
    return button;
  }

  requestAnimationFrame(function frame(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    const began = performance.now();
    simulation.advance(elapsed);
    const physics = performance.now() - began;
    view.draw(simulation.state(), elapsed, pageAngle(), raised());
    report?.(elapsed, physics, moving, simulation.state().progress);
    requestAnimationFrame(frame);
  });
}

/** Figures for tuning on a real phone, shown when the address ends in ?debug. */
function createReport(view: View) {
  const box = document.createElement("pre");
  box.className = "report";
  document.body.append(box);
  let frames = 0;
  let seconds = 0;
  let slowest = 0;
  let simulated = 0;
  return (elapsed: number, physics: number, moving: boolean, { status, step }: Progress) => {
    frames++;
    seconds += elapsed;
    slowest = Math.max(slowest, elapsed);
    simulated += physics;
    if (seconds < 0.5) return;
    box.textContent = [
      `${Math.round(frames / seconds)} fps, slowest ${Math.round(slowest * 1000)} ms, physics ${(simulated / frames).toFixed(1)} ms`,
      view.quality(),
      `secure ${isSecureContext}, page angle ${screen.orientation?.angle ?? "?"}`,
      moving ? "following the phone" : "no motion readings",
      `${status}, step ${step}`,
    ].join("\n");
    frames = seconds = slowest = simulated = 0;
  };
}

start().catch((error: unknown) => {
  console.error(error);
  // Defined in index.html, for browsers that cannot even load this file.
  (window as unknown as { cannotShow(): void }).cannotShow();
});
