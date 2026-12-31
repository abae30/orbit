import { STYLES } from "./rendering/see-through-styles";
import { SLIDERS, type Settings, rememberSettings, usualSettings } from "./settings";

/** The word Settings at the top of the page, from which the options unfold. They change `settings` itself, at once. */
export function createSettingsPanel(settings: Settings, showStyle: (name: string) => void): HTMLElement {
  const box = document.createElement("section");
  box.className = "settings";

  const body = document.createElement("div");
  body.className = "body";
  body.id = "settings";
  body.inert = true;
  const toggle = button("Settings", () => open(body.inert));
  toggle.className = "toggle";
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

  const inner = document.createElement("div");
  inner.append(heading("When the marble is hidden"), styles, heading("Tilting"), ...rows.map(({ row }) => row), defaults);
  body.append(inner);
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
