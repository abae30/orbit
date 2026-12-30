import { connectInput, connectReset } from "./input";
import { createView } from "./rendering";
import { createResetIcon } from "./reset-icon";
import { createSimulation } from "./simulation";
import { firstTrack } from "./track/first-track";

async function start() {
  const view = createView(firstTrack);
  const simulation = await createSimulation({ track: firstTrack });
  connectInput(view.canvas, simulation, view.shellRadius);
  const resetIcon = createResetIcon();
  connectReset(window, resetIcon, simulation);

  let last = performance.now();
  view.draw(simulation.state());
  // Nothing is on the page until the maze ball has been drawn once.
  document.body.append(view.canvas, resetIcon);

  requestAnimationFrame(function frame(now) {
    simulation.advance(Math.max(0, now - last) / 1000);
    last = now;
    view.draw(simulation.state());
    requestAnimationFrame(frame);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement("p");
  message.textContent = "Sorry, this browser can’t show the Maze Ball.";
  document.body.replaceChildren(message);
});
