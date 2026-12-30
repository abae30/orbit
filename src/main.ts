import { connectInput, connectReset } from "./input";
import { createGuide, createLeveller } from "./input/guide";
import { FIRST_VERSION, VERSIONS, type Version, createHands } from "./input/hands";
import { followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { type View, createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { createSteeringPanel, rememberedSteering } from "./steering-panel";
import { type Progress, type Quat, type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, multiply, rotate } from "./simulation/vector";
import { firstTrack } from "./track/first-track";

const asked = new URLSearchParams(location.search);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

/** Radians by which the maze ball is looked down on where the player steers the marble. */
const LOOK_DOWN = 0.6;
/** And how far a finger is dragged to push it fully, as a share of the shell's radius. */
const FULL_DRAG = 0.45;

async function start() {
  const view = createView(firstTrack, { level: LEVEL });
  const simulation = await createSimulation({ track: firstTrack });
  const handheld = mayHaveMotion();

  /** Whether the phone's motion is what turns the maze ball. */
  let moving = false;
  let version = VERSIONS[Number(location.hash.slice(1)) - FIRST_VERSION] ?? VERSIONS.find(({ adjustable }) => adjustable)!;
  const steering = rememberedSteering();
  const hands = createHands(version, steering);
  const panel = createSteeringPanel(steering, () => hands.level());
  const toLevel = createLeveller(firstTrack);
  const touches = new Set<number>();
  /** From the page's axes to the phone's, which differ once the browser turns the page. */
  const page = (): Quat =>
    fromRotationVector({ x: 0, y: 0, z: moving ? (-(screen.orientation?.angle ?? 0) * Math.PI) / 180 : 0 });
  /** Where the marble is steered, it is seen from somewhat above, so that the way ahead shows. */
  const eye = (): Quat => (version.guided ? multiply(fromRotationVector({ x: -LOOK_DOWN, y: 0, z: 0 }), page()) : page());
  const toScene = (v: Vec3) => rotate(eye(), v);
  const guide = createGuide(firstTrack);
  /** How far a finger has been dragged from where it was put down, as a share of what pushes the marble fully. */
  let dragged = { right: 0, near: 0 };
  function steer(elapsed: number) {
    const tilted = hands.pushes();
    const push = { right: tilted.right + dragged.right, near: tilted.near + dragged.near };
    const most = Math.max(1, Math.hypot(push.right, push.near));
    simulation.turn(guide({ right: push.right / most, near: push.near / most }, simulation.state(), Math.min(0.1, elapsed)));
  }

  connectInput(
    view.canvas,
    {
      turn(by) {
        if (!version.guided) return simulation.turn(toScene(by));
        const { x, y } = rotate(page(), by);
        // Two fingers only zoom.
        if (touches.size < 2) dragged = { right: dragged.right + y / FULL_DRAG, near: dragged.near + x / FULL_DRAG };
      },
      shake: (push) => simulation.shake(toScene(push)),
    },
    view,
  );
  const resetIcon = createResetIcon();
  function reset() {
    hands.level();
    simulation.reset();
    view.clearConfetti();
  }
  connectReset(window, resetIcon, { reset });

  view.canvas.addEventListener("pointerdown", ({ pointerId }) => {
    touches.add(pointerId);
    dragged = { right: 0, near: 0 };
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    view.canvas.addEventListener(type, ({ pointerId }) => {
      touches.delete(pointerId);
      dragged = { right: 0, near: 0 };
    });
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
    panel.box.hidden = !version.adjustable;
    document.body.append(panel.box);
    document.body.append(
      createVersionTabs(version, (next) => {
        version = next;
        panel.box.hidden = !next.adjustable;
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
      let read = performance.now();
      // Both need the tap itself, so neither may wait for the other.
      const following = followMotion(
        ({ x, y, z }) => simulation.pull({ x, y: y - 981, z }),
        (pose) => {
          // Some phones go on sending readings to a page that is out of sight.
          if (document.hidden) return;
          moving = true;
          const now = performance.now();
          simulation.turn(hands.turn(pose, { seconds: (now - read) / 1000, touched: touches.size > 0 }));
          read = now;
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
    if (version.guided) steer(elapsed);
    else simulation.turn(hands.pass(elapsed, version.adjustable ? toLevel(simulation.state()) : undefined));
    if (version.adjustable) {
      const { right, near } = hands.leans();
      panel.showTilt(right, near);
    }
    simulation.advance(elapsed);
    const physics = performance.now() - began;
    view.draw(simulation.state(), elapsed, eye());
    report?.(elapsed, physics, moving, simulation.state().progress);
    requestAnimationFrame(frame);
  });
}

/** Tabs to compare the ways to play. The address keeps the present one, as in #7. */
function createVersionTabs(present: Version, choose: (version: Version) => void) {
  const box = document.createElement("nav");
  box.className = "versions";
  const label = document.createElement("div");
  const row = document.createElement("div");
  const tabs = VERSIONS.map((version, i) => {
    const tab = document.createElement("button");
    const number = i + FIRST_VERSION;
    tab.textContent = String(number);
    tab.setAttribute("aria-label", `Version ${number}: ${version.name}`);
    tab.addEventListener("click", () => {
      history.replaceState(null, "", `#${number}`);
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
