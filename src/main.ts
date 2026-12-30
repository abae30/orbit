import { connectInput } from "./input";
import { createView } from "./rendering";
import { createSimulation } from "./simulation";
import { firstTrack } from "./track/first-track";

async function start() {
  const view = createView(firstTrack);
  const simulation = await createSimulation({ track: firstTrack });
  connectInput(view.canvas, simulation, view);

  let last = performance.now();
  view.draw(simulation.state(), 0);
  // Nothing is on the page until the maze ball has been drawn once.
  document.body.append(view.canvas);

  requestAnimationFrame(function frame(now) {
    const elapsed = Math.max(0, now - last) / 1000;
    last = now;
    simulation.advance(elapsed);
    view.draw(simulation.state(), elapsed);
    requestAnimationFrame(frame);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  const message = document.createElement("p");
  message.textContent = "Sorry, this browser can’t show the Maze Ball.";
  document.body.replaceChildren(message);
});
