/** Everything that trades looks for speed. */
export interface Quality {
  /** Draw the marble's reflections on every nth frame in which something moved. */
  reflectionInterval: number;
  /** Width in pixels of each face of the marble's reflections. */
  reflectionSize: number;
  /** Width in pixels of the map of shadows inside the shell. */
  shadowMapSize: number;
  /** Readings of that map for each pixel of the track. Fewer leaves more grain in soft shadows. */
  shadowSamples: number;
  /**
   * Most canvas pixels drawn per CSS pixel. What is seen through the shell is drawn at
   * the canvas's own resolution: any less, and the track's edges and numbers turn jagged.
   */
  maxPixelRatio: number;
}

const FULL: Readonly<Quality> = {
  reflectionInterval: 1,
  reflectionSize: 128,
  shadowMapSize: 2048,
  shadowSamples: 24,
  maxPixelRatio: 3,
};

/** From the best looking to the fastest: reflections go first and the sharpness of the track last. */
export const LEVELS: readonly Readonly<Quality>[] = [
  FULL,
  { ...FULL, reflectionInterval: 2 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64, shadowSamples: 12 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64, shadowSamples: 6, shadowMapSize: 1024 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64, shadowSamples: 6, shadowMapSize: 1024, maxPixelRatio: 2.5 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64, shadowSamples: 6, shadowMapSize: 1024, maxPixelRatio: 2 },
  { ...FULL, reflectionInterval: 4, reflectionSize: 64, shadowSamples: 6, shadowMapSize: 1024, maxPixelRatio: 1.5 },
];

/** Frames longer than this on average, in seconds, are not smooth: a 60 Hz display is missing one in eight. */
const SMOOTH = 0.019;
/** From here, two levels are given up at once. */
const VERY_SLOW = 0.028;
/** Speed is judged over this many frames, or this many seconds if that is sooner. */
const FRAMES = 30;
const SECONDS = 0.75;
/** Share of those frames, the slowest, that are taken for hitches. */
const HITCHES = 0.1;
/** Frames, or seconds if that is sooner, left out after a change or a pause while things settle. */
const SETTLING = { frames: 10, seconds: 0.3 };
/** A single frame longer than this, in seconds, is a pause and not slowness. */
const PAUSE = 0.25;
/** Seconds of smooth movement before a better level is tried. Doubles each time that fails. */
const FIRST_WAIT = 15;
/** Once the wait is longer than this, no better level is tried again. */
const LONGEST_WAIT = 60;
/** Frames still taking this share of the time at the lowest level were never slow because of the drawing. */
const IN_VAIN = 0.92;

/**
 * Chooses a level of quality, 0 being the best, from how long frames take. It
 * never settles into going back and forth: each failed climb makes the next
 * rarer, and after a few there are no more.
 */
export function createAdjuster(levels: number) {
  const lowest = levels - 1;
  let level = 0;
  let frames: number[] = [];
  let time = 0;
  /** Seconds in which something moved. */
  let moved = 0;
  let settling = true;
  let paused = false;

  let smooth = SMOOTH;
  let wait = FIRST_WAIT;
  let smoothFor = 0;
  let climbed = false;
  /** Where the present way down began, and how long frames took there. */
  let descent: { from: number; took: number } | null = null;
  let undone = 0;

  function restart() {
    frames = [];
    time = moved = 0;
  }

  function change(to: number) {
    level = to;
    smoothFor = 0;
    settling = true;
  }

  function judge(took: number, movedFor: number) {
    if (took <= smooth) {
      descent = null;
      // Whatever held the display back has gone.
      if (took < smooth * 0.7) smooth = SMOOTH;
      smoothFor += movedFor;
      if (level > 0 && smoothFor >= wait && wait <= LONGEST_WAIT) {
        climbed = true;
        change(level - 1);
      }
      return;
    }
    smoothFor = 0;
    if (level < lowest) {
      descent ??= { from: level, took };
      const down = took > VERY_SLOW && !climbed ? 2 : 1;
      if (climbed) wait *= 2;
      climbed = false;
      change(Math.min(lowest, level + down));
    } else if (descent && took > descent.took * IN_VAIN && undone < 2) {
      undone++;
      smooth = took * 1.1;
      const { from } = descent;
      descent = null;
      change(from);
    }
  }

  return {
    level: () => level,
    /** Tell of one frame: the seconds since the one before, and whether anything in it moved. */
    frame(elapsed: number, moving: boolean) {
      // Two in a row are no pause, but a device that is far too slow.
      const pause = elapsed > PAUSE && !paused;
      paused = elapsed > PAUSE;
      if (pause) {
        settling = true;
        restart();
        return;
      }
      frames.push(elapsed);
      time += elapsed;
      if (moving) moved += elapsed;
      const enough = settling ? SETTLING : { frames: FRAMES, seconds: SECONDS };
      if (frames.length < enough.frames && time < enough.seconds) return;
      const usual = frames.sort((a, b) => a - b).slice(0, Math.ceil(frames.length * (1 - HITCHES)));
      const took = usual.reduce((sum, each) => sum + each, 0) / usual.length;
      const movedFor = moved;
      restart();
      if (settling) settling = false;
      else judge(took, movedFor);
    },
  };
}
