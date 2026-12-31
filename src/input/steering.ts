/** How the phone's tilt steers the maze ball. Players can adjust some of it in the settings. */
export interface Steering {
  /** How fast it turns for the same tilt: degrees a second, for each degree past the dead zone. */
  sensitivity: number;
  /** The fastest that a held tilt turns it, in degrees a second. */
  topSpeed: number;
  /** Degrees of tilt that still count as level. */
  deadZone: number;
  /** How quickly the track under the marble is levelled while the phone is held level. 0 is not at all. */
  selfLevel: number;
  /** How far it moves with the hand at once, as a share of the hand's own movement. */
  snappiness: number;
}

/** As it is until a player adjusts it: the owner's own choice, found with sliders on their phone. */
export const STEERING: Readonly<Steering> = {
  sensitivity: 6,
  topSpeed: 60,
  deadZone: 4.5,
  selfLevel: 0,
  snappiness: 0.75,
};
