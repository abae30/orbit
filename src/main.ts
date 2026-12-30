import { connectInput, connectReset } from "./input";
import { createHands } from "./input/hands";
import { createLeveller } from "./input/leveller";
import { followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { STEERING } from "./input/steering";
import { type View, createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { type Progress, type Quat, type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, rotate } from "./simulation/vector";
import { BALLS } from "./track/balls";

const asked = new URLSearchParams(location.search);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

async function start() {
  // The address says which ball, as in #3.
  const chosen = Math.min(BALLS.length, Math.max(1, Math.round(Number(location.hash.slice(1))) || 1));
  const track = BALLS[chosen - 1]!.ball;
  const view = createView(track, { level: LEVEL });
  const simulation = await createSimulation({ track });
  const handheld = mayHaveMotion();

  /** Whether the phone's motion is what turns the maze ball. */
  let moving = false;
  const hands = createHands();
  const toLevel = createLeveller(track);
  /** From the page's axes to the phone's, which differ once the browser turns the page. */
  const page = (): Quat =>
    fromRotationVector({ x: 0, y: 0, z: moving ? (-(screen.orientation?.angle ?? 0) * Math.PI) / 180 : 0 });
  const toScene = (v: Vec3) => rotate(page(), v);
  connectInput(
    view.canvas,
    {
      turn: (by) => simulation.turn(toScene(by)),
      shake: (push) => simulation.shake(toScene(push)),
    },
    view,
  );
  const resetIcon = createResetIcon();
  function reset(fromStart?: boolean) {
    hands.level();
    simulation.reset(fromStart);
    view.clearConfetti();
  }
  connectReset(window, resetIcon, { reset });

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
  document.body.append(createBallTabs(chosen));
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
        ({ x, y, z }) => simulation.pull({ x, y: y - 981, z }),
        (pose) => {
          // Some phones go on sending readings to a page that is out of sight.
          if (document.hidden) return;
          moving = true;
          simulation.turn(hands.turn(pose));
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
    simulation.turn(hands.pass(elapsed, STEERING.selfLevel > 0 ? toLevel(simulation.state()) : undefined));
    simulation.advance(elapsed);
    const physics = performance.now() - began;
    view.draw(simulation.state(), elapsed, page());
    report?.(elapsed, physics, moving, simulation.state().progress);
    requestAnimationFrame(frame);
  });
}

/** Tabs to compare the balls. Changing loads the page afresh, so that nothing of the last one stays in memory. */
function createBallTabs(present: number) {
  const box = document.createElement("nav");
  box.className = "balls";
  const label = document.createElement("div");
  label.textContent = BALLS[present - 1]!.name;
  const row = document.createElement("div");
  BALLS.forEach(({ name }, i) => {
    const tab = document.createElement("button");
    tab.textContent = String(i + 1);
    tab.setAttribute("aria-label", name);
    tab.setAttribute("aria-pressed", String(i + 1 === present));
    tab.addEventListener("click", () => {
      if (i + 1 === present) return;
      history.replaceState(null, "", `#${i + 1}`);
      location.reload();
    });
    row.append(tab);
  });
  box.append(label, row);
  return box;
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
