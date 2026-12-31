import { createBallPicker } from "./ball-picker";
import { connectInput, connectReset } from "./input";
import { createHands } from "./input/hands";
import { createLeveller } from "./input/leveller";
import { followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { createPreparer } from "./preparing";
import { type View, createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { rememberedSettings, styleNamed } from "./settings";
import { createSettingsPanel } from "./settings-panel";
import { type Progress, type Quat, type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, rotate } from "./simulation/vector";
import { BALLS } from "./track/balls";

const asked = new URLSearchParams(location.search);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

async function start() {
  // The address says which ball, as in #7.
  const first = Math.min(BALLS.length, Math.max(1, Math.round(Number(location.hash.slice(1))) || 1)) - 1;
  const settings = rememberedSettings();
  const preparer = createPreparer();
  let track = BALLS[first]!.ball;
  const [prepared, firstSimulation] = await Promise.all([preparer.prepare(first), createSimulation({ track })]);
  let simulation = firstSimulation;
  const view = createView(track, { level: LEVEL, seeThrough: styleNamed(settings.seeThrough), prepared });
  const handheld = mayHaveMotion();

  /** Whether the phone's motion is what turns the maze ball. */
  let moving = false;
  const hands = createHands(settings.steering);
  let toLevel = createLeveller(track);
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
  // Says how to play, until play begins.
  const how = document.createElement("div");
  how.className = "how";
  how.textContent = handheld ? "Tilt your phone or drag your finger" : "Drag your mouse";
  document.body.append(how);
  if (handheld) document.body.append(createStartButton());
  // Without a button to start with, play begins with the first drag.
  else view.canvas.addEventListener("pointerdown", () => how.remove(), { once: true });
  document.body.append(
    createBallPicker(BALLS.map(({ name }) => name), first, (ball) => void change(ball)),
    createSettingsPanel(settings, (name) => view.setSeeThrough(styleNamed(name))),
  );
  // To see the confetti without finishing, add ?confetti to the address.
  if (asked.has("confetti")) setTimeout(view.celebrate, 1000);
  const report = asked.has("debug") ? createReport(view) : null;

  function createStartButton() {
    const button = document.createElement("button");
    button.className = "start";
    button.textContent = "Tap to start";
    button.addEventListener("click", () => {
      button.remove();
      how.remove();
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

  let wanted = first;
  /** Puts another ball in place of this one, which stays in play until the other is ready. */
  async function change(ball: number) {
    wanted = ball;
    history.replaceState(null, "", `#${ball + 1}`);
    const next = BALLS[ball]!.ball;
    const prepared = await preparer.prepare(ball);
    // The swap holds everything up for a moment, so let the number light up first.
    await new Promise((shown) => requestAnimationFrame(() => setTimeout(shown)));
    // Another may have been chosen meanwhile, or this one again.
    if (ball !== wanted || next === track) return;
    const following = await createSimulation({ track: next });
    if (ball !== wanted || next === track) return following.end();
    const picture = pictureOf(view, () => view.draw(simulation.state(), 0, page()));
    simulation.end();
    [track, simulation, toLevel] = [next, following, createLeveller(next)];
    hands.level();
    view.setTrack(track, prepared);
    view.draw(simulation.state(), 0, page());
    last = performance.now();
    picture.fade();
    void preparer.expectBeside(ball);
  }
  void preparer.expectBeside(first);

  requestAnimationFrame(function frame(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    const began = performance.now();
    simulation.turn(hands.pass(elapsed, settings.steering.selfLevel > 0 ? toLevel(simulation.state()) : undefined));
    simulation.advance(elapsed);
    const physics = performance.now() - began;
    view.draw(simulation.state(), elapsed, page());
    report?.(elapsed, physics, moving, simulation.state().progress);
    requestAnimationFrame(frame);
  });
}

/** A still of what is on the canvas, laid over it, to fade into whatever is drawn next. */
function pictureOf({ canvas }: View, draw: () => void) {
  const still = document.createElement("canvas");
  still.className = "still";
  still.width = canvas.width;
  still.height = canvas.height;
  // A canvas keeps what was drawn only until the browser has shown it.
  draw();
  still.getContext("2d")?.drawImage(canvas, 0, 0);
  canvas.after(still);
  return {
    fade() {
      // Two frames, for the first may take long to draw.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          still.style.opacity = "0";
          setTimeout(() => still.remove(), 600);
        }),
      );
    },
  };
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
