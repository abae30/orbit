import { connectInput, connectReset } from "./input";
import { VERSIONS, type Version, createHands, followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { type View, createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { type Progress, type Quat, type Vec3, createSimulation } from "./simulation";
import { IDENTITY, conjugate, fromRotationVector, multiply, rotate } from "./simulation/vector";
import { firstTrack } from "./track/first-track";

const asked = new URLSearchParams(location.search);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

async function start() {
  const view = createView(firstTrack, { level: LEVEL });
  const simulation = await createSimulation({ track: firstTrack });
  const handheld = mayHaveMotion();

  /** Whether the phone's motion is what turns the maze ball. */
  let moving = false;
  let version = VERSIONS[Number(location.hash.slice(1)) - 1] ?? VERSIONS[0]!;
  const hands = createHands(version);
  const touches = new Set<number>();
  /** From the page's axes to the scene's. */
  const eye = (): Quat => {
    if (!moving) return IDENTITY;
    const page = fromRotationVector({ x: 0, y: 0, z: (-(screen.orientation?.angle ?? 0) * Math.PI) / 180 });
    const seen = multiply(hands.eye(), page);
    if (version.ball !== "room") return seen;
    // The maze ball takes a moment to catch up with the hand. Were the eye ahead of it,
    // it would swim about on the screen whenever the phone moves.
    return multiply(multiply(simulation.state().orientation, conjugate(simulation.asked())), seen);
  };
  const toScene = (v: Vec3) => rotate(eye(), v);

  connectInput(
    view.canvas,
    { turn: (by) => simulation.turn(toScene(by)), shake: (push) => simulation.shake(toScene(push)) },
    view,
  );
  const resetIcon = createResetIcon();
  function reset() {
    hands.level();
    simulation.reset();
    view.clearConfetti();
  }
  connectReset(window, resetIcon, { reset });

  view.canvas.addEventListener("pointerdown", ({ pointerId }) => touches.add(pointerId));
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    view.canvas.addEventListener(type, ({ pointerId }) => touches.delete(pointerId));
  }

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
  if (handheld) {
    document.body.append(createStartButton());
    document.body.append(
      createVersionTabs(version, (next) => {
        version = next;
        hands.use(next);
        reset();
      }),
    );
  }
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
          const { x, y, z } = rotate(hands.eye(), jolt);
          simulation.pull({ x, y: y - 981, z });
        },
        (pose) => {
          // Some phones go on sending readings to a page that is out of sight.
          if (document.hidden) return;
          moving = true;
          simulation.turn(hands.turn(pose, touches.size > 0));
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
    view.draw(simulation.state(), elapsed, eye());
    report?.(elapsed, physics, moving, simulation.state().progress);
    requestAnimationFrame(frame);
  });
}

/** Tabs to compare the ways to play. The address keeps the present one, as in #3. */
function createVersionTabs(present: Version, choose: (version: Version) => void) {
  const box = document.createElement("nav");
  box.className = "versions";
  const label = document.createElement("div");
  const row = document.createElement("div");
  const tabs = VERSIONS.map((version, i) => {
    const tab = document.createElement("button");
    tab.textContent = String(i + 1);
    tab.setAttribute("aria-label", `Version ${i + 1}: ${version.name}`);
    tab.addEventListener("click", () => {
      history.replaceState(null, "", `#${i + 1}`);
      show(version);
      choose(version);
    });
    return tab;
  });
  function show(version: Version) {
    const name = document.createElement("strong");
    name.textContent = version.name;
    label.replaceChildren(name, document.createElement("br"), version.hint);
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(VERSIONS[i] === version)));
  }
  show(present);
  row.append(...tabs);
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
