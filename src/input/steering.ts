/** What the player can adjust about steering by tilt, and how each is shown on its slider. */
export const ADJUSTMENTS = {
  sensitivity: { label: "Sensitivity", says: "how fast it turns for the same tilt", min: 0.5, max: 10, step: 0.5, start: 3.5, unit: "" },
  topSpeed: { label: "Top speed", says: "the fastest it ever turns", min: 30, max: 360, step: 10, start: 150, unit: "°/s" },
  deadZone: { label: "Dead zone", says: "how much tilt still counts as level", min: 0, max: 15, step: 0.5, start: 4, unit: "°" },
  selfLevel: { label: "Self-level", says: "how quickly it levels when you hold level", min: 0, max: 8, step: 0.5, start: 3, unit: "" },
  snappiness: { label: "Snappiness", says: "how much it moves with your hand right away", min: 0, max: 3, step: 0.25, start: 1, unit: "" },
} as const;

export type Adjustment = keyof typeof ADJUSTMENTS;
export type Steering = Record<Adjustment, number>;

export const ORDER = Object.keys(ADJUSTMENTS) as Adjustment[];

export function usualSteering(): Steering {
  return Object.fromEntries(ORDER.map((name) => [name, ADJUSTMENTS[name].start])) as Steering;
}

/** Steering as it was stored, with anything missing or senseless as usual. */
export function readSteering(stored: string | null): Steering {
  const steering = usualSteering();
  let kept: unknown;
  try {
    kept = JSON.parse(stored ?? "null");
  } catch {
    return steering;
  }
  if (typeof kept !== "object" || kept === null) return steering;
  for (const name of ORDER) {
    const value = (kept as Partial<Record<Adjustment, unknown>>)[name];
    const { min, max } = ADJUSTMENTS[name];
    if (typeof value === "number" && value >= min && value <= max) steering[name] = value;
  }
  return steering;
}
