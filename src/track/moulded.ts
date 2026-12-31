import type { Section, Station, TrackColor } from "./index";
import { type Scoop, type ScoopPlace, scoop } from "./mainstays";
import type { Obstacle } from "./obstacles";

/**
 * The obstacles and the scoop, made over from curled gutter into flat floors between thin
 * upright lips, as on a real maze ball.
 */

/** `tall` multiplies the height of its edges. */
export function lipped<T extends Station>(station: T, tall = 1): T {
  if (station.lips) return station;
  const [left, right] = station.rims ?? [station.rim, station.rim];
  return { ...station, rim: 0, rims: undefined, back: undefined, lips: [left * tall, right * tall] };
}

/**
 * Any obstacle, with lips in place of curled edges on what the marble runs on. `colors` says
 * what each of its colors becomes. Not for two-faced track: that needs a lane on each face.
 * Nor for `tippingGate`, which works only by its curled edges.
 */
export function moulded<T extends Obstacle>(obstacle: T, { colors = {}, tall = 1 }: { colors?: Partial<Record<TrackColor, TrackColor>>; tall?: number } = {}): T {
  const dyed = <C extends { color: TrackColor }>(it: C): C => ({ ...it, color: colors[it.color] ?? it.color });
  const section = (it: Section): Section => ({
    ...dyed(it),
    ...(!it.form && { stations: it.stations.map((station) => lipped(station, tall)) }),
    ...(it.flaps && { flaps: it.flaps.map(dyed) }),
    ...(it.supports && {
      supports: it.supports.map((support) => ({ ...support, color: colors[support.color ?? "off-white"] ?? support.color })),
    }),
  });
  return { ...obstacle, sections: obstacle.sections.map(section), end: lipped(obstacle.end, tall) };
}

/**
 * Where play begins, and the way back to it: a flat lipped chute whose mouth lies against the
 * shell. A marble that fell off rolls around the shell, over the mouth and down into the hollow,
 * where it waits. Carry on from `end`. Space and placing are as for `scoop`.
 */
export function home(place: ScoopPlace): Scoop {
  const made = moulded(scoop(place));
  const [mouth, throat, hollow, end] = made.sections[0]!.stations as [Station, Station, Station, Station];
  const waiting: Station = { ...hollow, width: 1.9, lips: [0.6, 0.6] };
  const out: Station = { ...end, width: 1.6, lips: [0.5, 0.5] };
  return {
    ...made,
    hollow: waiting,
    end: out,
    sections: [
      {
        ...made.sections[0]!,
        name: "home",
        // Its flat floor lies a little deeper than the shell at both corners of the mouth, so nothing stops the marble there.
        stations: [{ ...mouth, width: 2.6, lips: [0, 0] }, { ...throat, width: 2.4, lips: [0.6, 0.6] }, waiting, out],
      },
    ],
  };
}
