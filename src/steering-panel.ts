import { ADJUSTMENTS, ORDER, type Steering, readSteering, usualSteering } from "./input/steering";

const STORED = "steering";
/** Degrees of tilt at the rim of the dial that shows how the phone is held. */
const RIM = 15;

/** Remembers it on this device only, where the browser lets it. */
export function rememberedSteering(): Steering {
  try {
    return readSteering(localStorage.getItem(STORED));
  } catch {
    return usualSteering();
  }
}

/**
 * Sliders to tune steering while playing. They change `steering` itself. The dial
 * shows the phone's tilt as a dot, and as a ring how far that counts as level.
 */
export function createSteeringPanel(steering: Steering, setLevel: () => void) {
  const box = document.createElement("section");
  box.className = "steering";
  const toggle = button("Hide", () => {
    box.classList.toggle("closed");
    toggle.textContent = box.classList.contains("closed") ? "Adjust" : "Hide";
  });
  toggle.className = "toggle";

  const rows = ORDER.map((name) => {
    const { label, says, min, max, step, unit } = ADJUSTMENTS[name];
    const row = document.createElement("label");
    row.title = says;
    const words = document.createElement("span");
    words.textContent = label;
    const slider = document.createElement("input");
    slider.type = "range";
    Object.assign(slider, { min: String(min), max: String(max), step: String(step) });
    const value = document.createElement("output");
    const show = () => {
      slider.value = String(steering[name]);
      value.textContent = `${steering[name]}${unit}`;
    };
    slider.addEventListener("input", () => {
      steering[name] = Number(slider.value);
      show();
      keep();
    });
    show();
    row.append(words, slider, value);
    return { row, show };
  });

  function keep() {
    try {
      localStorage.setItem(STORED, JSON.stringify(steering));
    } catch {
      // It lasts until the page is closed, then.
    }
  }

  const dial = document.createElement("div");
  dial.className = "dial";
  const ring = document.createElement("i");
  const dot = document.createElement("b");
  dial.append(ring, dot);
  const head = document.createElement("div");
  head.className = "head";
  head.append(
    dial,
    button("Set level", setLevel),
    button("Defaults", () => {
      Object.assign(steering, usualSteering());
      for (const { show } of rows) show();
      keep();
    }),
    toggle,
  );
  const body = document.createElement("div");
  body.className = "body";
  body.append(...rows.map(({ row }) => row));
  box.append(head, body);

  return {
    box,
    /** Shows a tilt in degrees: to the right, and towards the player. */
    showTilt(right: number, near: number) {
      const far = Math.hypot(right, near);
      const share = far > RIM ? 1 / far : 1 / RIM;
      dot.style.transform = `translate(${right * share * 20}px, ${near * share * 20}px)`;
      dial.classList.toggle("level", far <= steering.deadZone);
      ring.style.width = ring.style.height = `${(steering.deadZone / RIM) * 40}px`;
    },
  };
}

function button(text: string, press: () => void): HTMLButtonElement {
  const made = document.createElement("button");
  made.textContent = text;
  made.addEventListener("click", press);
  return made;
}
