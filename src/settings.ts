import { STEERING, type Steering } from "./input/steering";
import { STYLES } from "./rendering/see-through-styles";

/** What a player can adjust. Kept on their own device only. */
export interface Settings {
  /** The name of the way that the marble shows behind track. */
  seeThrough: string;
  steering: Steering;
}

/** The sliders for steering, in the order they are shown. */
export const SLIDERS: readonly { name: keyof Steering; label: string; min: number; max: number; step: number; unit: string }[] = [
  { name: "sensitivity", label: "Sensitivity", min: 0.5, max: 12, step: 0.5, unit: "" },
  { name: "topSpeed", label: "Top speed", min: 20, max: 180, step: 5, unit: "°/s" },
  { name: "deadZone", label: "Dead zone", min: 0, max: 15, step: 0.5, unit: "°" },
  { name: "selfLevel", label: "Self-level", min: 0, max: 8, step: 0.5, unit: "" },
  { name: "snappiness", label: "Snappiness", min: 0, max: 2, step: 0.05, unit: "" },
];

export const usualSettings = (): Settings => ({ seeThrough: STYLES[0]!.name, steering: { ...STEERING } });

export const styleNamed = (name: string) => STYLES.find((style) => style.name === name) ?? STYLES[0]!;

/** Settings as they were stored, with anything missing or senseless as usual. */
export function readSettings(stored: string | null): Settings {
  const settings = usualSettings();
  let kept: unknown;
  try {
    kept = JSON.parse(stored ?? "null");
  } catch {
    return settings;
  }
  if (typeof kept !== "object" || kept === null) return settings;
  const { seeThrough, steering } = kept as { seeThrough?: unknown; steering?: Partial<Record<keyof Steering, unknown>> | null };
  if (typeof seeThrough === "string") settings.seeThrough = styleNamed(seeThrough).name;
  for (const { name, min, max } of SLIDERS) {
    const value = steering?.[name];
    if (typeof value === "number" && value >= min && value <= max) settings.steering[name] = value;
  }
  return settings;
}

const STORED = "settings";

export function rememberedSettings(): Settings {
  try {
    return readSettings(localStorage.getItem(STORED));
  } catch {
    // A browser may forbid storage altogether.
    return usualSettings();
  }
}

export function rememberSettings(settings: Settings) {
  try {
    localStorage.setItem(STORED, JSON.stringify(settings));
  } catch {
    // They last until the page is closed, then.
  }
}
