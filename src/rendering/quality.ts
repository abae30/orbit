/**
 * Everything that trades looks for speed, in the order it is best given up:
 * the marble's reflections first, then what is seen through the shell.
 */
export interface Quality {
  /** Draw the marble's reflections on every nth frame in which something moved. */
  reflectionInterval: number;
  /** Width in pixels of each face of the marble's reflections. */
  reflectionSize: number;
  /** Resolution of the view through the shell, as a share of the canvas. */
  transmissionScale: number;
  /** Width in pixels of the map of shadows inside the shell. */
  shadowMapSize: number;
  /** Readings of that map for each pixel of the track. Fewer leaves more grain in soft shadows. */
  shadowSamples: number;
  /** Most canvas pixels drawn per CSS pixel. */
  maxPixelRatio: number;
}

export const FULL_QUALITY: Readonly<Quality> = {
  reflectionInterval: 1,
  reflectionSize: 128,
  transmissionScale: 1,
  shadowMapSize: 2048,
  shadowSamples: 24,
  maxPixelRatio: 2,
};
