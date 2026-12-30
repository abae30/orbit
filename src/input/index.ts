import type { Simulation } from "../simulation";

/**
 * Turns pointer drags on `surface` into commands. `shellRadius` gives the
 * shell's present size in pixels, so its face keeps up with the pointer.
 */
export function connectInput(
  surface: HTMLElement,
  commands: Pick<Simulation, "turn">,
  shellRadius: () => number,
): void {
  let drag: { pointer: number; x: number; y: number } | null = null;

  surface.addEventListener("pointerdown", (event) => {
    if (drag || event.button !== 0) return;
    // Capture keeps the drag alive once the pointer leaves the shell or window.
    surface.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  });

  surface.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const radius = shellRadius();
    // Dragging right turns about the upward axis; dragging down tips the top forward.
    commands.turn({
      x: (event.clientY - drag.y) / radius,
      y: (event.clientX - drag.x) / radius,
      z: 0,
    });
    drag.x = event.clientX;
    drag.y = event.clientY;
  });

  // Fires after a release, a cancelled touch, or anything else that ends the drag.
  surface.addEventListener("lostpointercapture", (event) => {
    if (drag?.pointer === event.pointerId) drag = null;
  });
}
