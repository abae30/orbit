import { STYLES } from "./rendering/see-through-styles";
import { SLIDERS, type Settings, rememberSettings, usualSettings } from "./settings";

/** Most that a finger slips in a tap, in CSS pixels. */
const TAP = 8;

const COG = `
  <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
    <path d="M6.67 3.18L6.87 1.40L9.13 1.40L9.33 3.18L10.46 3.65L11.87 2.53L13.47 4.13L12.35 5.54L12.82 6.67L14.60 6.87L14.60 9.13L12.82 9.33L12.35 10.46L13.47 11.87L11.87 13.47L10.46 12.35L9.33 12.82L9.13 14.60L6.87 14.60L6.67 12.82L5.54 12.35L4.13 13.47L2.53 11.87L3.65 10.46L3.18 9.33L1.40 9.13L1.40 6.87L3.18 6.67L3.65 5.54L2.53 4.13L4.13 2.53L5.54 3.65Z" />
    <circle cx="8" cy="8" r="2.1" />
  </svg>`;

/**
 * A pale cog across from the reset icon, out of which the options grow. They change `settings`
 * itself, at once. The maze ball stays in sight and in hand, to feel each change; a tap on it,
 * on the cog or on Escape puts the options away.
 */
export function createSettingsPanel(settings: Settings, showStyle: (name: string) => void): HTMLElement {
  const box = document.createElement("section");
  box.className = "settings";

  const body = document.createElement("div");
  body.className = "body";
  body.id = "settings";
  body.inert = true;
  const toggle = button("", () => open(body.inert));
  toggle.className = "cog";
  toggle.innerHTML = COG;
  toggle.setAttribute("aria-label", "Settings");
  toggle.setAttribute("aria-controls", body.id);
  toggle.setAttribute("aria-expanded", "false");
  function open(on: boolean) {
    body.inert = !on;
    box.classList.toggle("open", on);
    toggle.setAttribute("aria-expanded", String(on));
  }
  window.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape" || body.inert) return;
    open(false);
    toggle.focus();
  });
  let pressed = { x: 0, y: 0 };
  window.addEventListener("pointerdown", ({ clientX: x, clientY: y }) => (pressed = { x, y }));
  window.addEventListener("click", ({ target, clientX, clientY }) => {
    // A mouse clicks at the end of a drag, too, and that only turns the maze ball.
    const dragged = Math.hypot(clientX - pressed.x, clientY - pressed.y) > TAP;
    if (!dragged && target instanceof Element && target.matches("canvas, .start")) open(false);
  });

  const styles = document.createElement("div");
  styles.className = "choices";
  styles.setAttribute("role", "group");
  styles.setAttribute("aria-label", "When the marble is hidden");
  const choices = STYLES.map(({ name }) => {
    const choice = button(name, () => {
      if (settings.seeThrough === name) return;
      settings.seeThrough = name;
      showStyle(name);
      changed();
    });
    styles.append(choice);
    return { choice, name };
  });

  const rows = SLIDERS.map(({ name, label, min, max, step, unit }) => {
    const row = document.createElement("label");
    const words = document.createElement("span");
    words.textContent = label;
    const slider = document.createElement("input");
    slider.type = "range";
    Object.assign(slider, { min: String(min), max: String(max), step: String(step) });
    const value = document.createElement("output");
    slider.addEventListener("input", () => {
      settings.steering[name] = Number(slider.value);
      changed();
    });
    row.append(words, slider, value);
    return {
      row,
      show() {
        slider.value = String(settings.steering[name]);
        value.textContent = `${settings.steering[name]}${unit}`;
        slider.setAttribute("aria-valuetext", value.textContent);
      },
    };
  });

  function show() {
    for (const { choice, name } of choices) choice.setAttribute("aria-pressed", String(name === settings.seeThrough));
    for (const row of rows) row.show();
  }
  function changed() {
    show();
    rememberSettings(settings);
  }
  show();

  const defaults = button("Back to defaults", () => {
    const usual = usualSettings();
    if (usual.seeThrough !== settings.seeThrough) showStyle(usual.seeThrough);
    settings.seeThrough = usual.seeThrough;
    Object.assign(settings.steering, usual.steering);
    changed();
  });
  defaults.className = "defaults";

  body.append(heading("When the marble is hidden"), styles, heading("Tilting"), ...rows.map(({ row }) => row), defaults);
  box.append(toggle, body);
  return box;
}

function heading(text: string) {
  const made = document.createElement("h2");
  made.textContent = text;
  return made;
}

function button(text: string, press: () => void): HTMLButtonElement {
  const made = document.createElement("button");
  made.type = "button";
  made.textContent = text;
  made.addEventListener("click", press);
  return made;
}
