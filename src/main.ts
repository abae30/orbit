import { connectInput, connectReset } from "./input";
import { createHands } from "./input/hands";
import { createLeveller } from "./input/leveller";
import { followMotion, holdPortrait, mayHaveMotion } from "./input/motion";
import { STEERING } from "./input/steering";
import { type View, createView } from "./rendering";
import { STYLES } from "./rendering/see-through-styles";
import { createResetIcon } from "./reset-icon";
import { type Progress, type Quat, type Vec3, createSimulation } from "./simulation";
import { fromRotationVector, rotate } from "./simulation/vector";
import { BALLS, LATEST } from "./track/balls";

const asked = new URLSearchParams(location.search);
/** Quality adjusts itself unless the address asks for one level, as with ?quality=0 for the best. */
const LEVEL = asked.has("quality") ? Math.round(Number(asked.get("quality"))) || 0 : undefined;

async function start() {
  // The address says which ball and which way of seeing through it, as in #7b.
  const [, number, letter] = /^#(\d*)([a-z]?)/.exec(location.hash) ?? [];
  const chosen = Math.min(BALLS.length, Math.max(1, Number(number) || LATEST.from));
  let style = Math.max(0, STYLES.findIndex((_, i) => letterOf(i) === letter));
  const track = BALLS[chosen - 1]!.ball;
  const view = createView(track, { level: LEVEL, seeThrough: STYLES[style] });
  const address = (ball: number) => `#${ball}${letterOf(style)}`;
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
  document.body.append(
    createBallTabs(chosen, address),
    // Changes at once, so that the marble can be seen in the same place both ways.
    createTabs("styles", STYLES.map(({ name }, i) => ({ text: letterOf(i).toUpperCase(), name })), style, (i) => {
      style = i;
      history.replaceState(null, "", address(chosen));
      view.setSeeThrough(STYLES[i]!);
    }),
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

const letterOf = (style: number) => String.fromCharCode(97 + style);

/** A row of tabs under the name of the one that is chosen. */
function createTabs(className: string, tabs: readonly { text: string; name: string }[], present: number, choose: (index: number) => void) {
  const box = document.createElement("nav");
  box.className = `tabs ${className}`;
  const label = document.createElement("div");
  const row = document.createElement("div");
  const buttons = tabs.map(({ text, name }, i) => {
    const tab = document.createElement("button");
    tab.textContent = text;
    tab.setAttribute("aria-label", name);
    tab.addEventListener("click", () => {
      if (tab.getAttribute("aria-pressed") === "true") return;
      show(i);
      choose(i);
    });
    row.append(tab);
    return tab;
  });
  function show(index: number) {
    label.textContent = tabs[index]?.name ?? "";
    buttons.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
  }
  show(present);
  box.append(label, row);
  return box;
}

/**
 * Tabs to compare the balls, the latest or those kept from before. Changing loads the page
 * afresh, so that nothing of the last one stays in memory.
 */
function createBallTabs(present: number, address: (ball: number) => string) {
  const go = (ball: number) => {
    history.replaceState(null, "", address(ball));
    location.reload();
  };
  const latest = present >= LATEST.from;
  const first = latest ? LATEST.from : 1;
  const set = BALLS.slice(first - 1, latest ? LATEST.to : LATEST.from - 1);
  const box = createTabs("balls", set.map(({ name }, i) => ({ text: String(i + 1), name })), present - first, (i) => go(first + i));
  const other = document.createElement("button");
  other.className = "other";
  other.textContent = latest ? "Saved balls" : "New balls";
  other.addEventListener("click", () => go(latest ? 1 : LATEST.from));
  box.append(other);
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
