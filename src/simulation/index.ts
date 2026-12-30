import RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS } from "../dimensions";
import type { Track } from "../track";
import { firstTrack } from "../track/first-track";
import { createHandling } from "./handling";
import { createShellContact } from "./shell-contact";
import { type Progress, createTrackContact } from "./track-contact";
import { type Quat, type Vec3, lerp, slerp } from "./vector";

export type { Progress } from "./track-contact";
export type { Quat, Vec3 } from "./vector";

/**
 * Positions are in centimetres and seconds, in screen axes: x right, y up,
 * z towards the viewer, with the origin at the centre of the shell.
 */
export interface SimulationState {
  /** How the shell and track are turned from their opening pose. */
  orientation: Quat;
  marble: {
    position: Vec3;
    velocity: Vec3;
    orientation: Quat;
  };
  /** How the marble is getting on along the track. */
  progress: Progress;
}

export interface Simulation {
  /**
   * Turn the maze ball by a rotation in screen axes: the vector's direction is
   * the axis (right-hand rule) and its length the angle in radians.
   */
  turn(rotation: Vec3): void;
  /**
   * Move time forward by the seconds that passed since the last call. Physics
   * runs in fixed increments; a long pause, such as a hidden tab, is discarded.
   */
  advance(elapsed: number): void;
  /** A snapshot of the present moment. */
  state(): SimulationState;
}

export interface SimulationOptions {
  /** Defaults to the first track. */
  track?: Track;
  /** Where the marble is released. Defaults to the track's start. */
  marbleStart?: Vec3;
}

/** Physics always moves in steps of this length, whatever the display does. */
const STEP = 1 / 480;
/** A gap longer than this, in seconds, is a pause and not a slow frame. */
const LONGEST_FRAME = 0.25;
const GRAVITY = 981;
/** Tells the engine the typical size of things, which sets its tolerances. */
const LENGTH_UNIT = 10;
/** Contact stiffness in hertz. Softer lets the marble sink in, and fast hits push through. */
const CONTACT_FREQUENCY = 120;
const STEEL_DENSITY = 7.8;
/** Stands in for rolling resistance, which the physics engine does not model. */
const ROLLING_DAMPING = 1.5;

export async function createSimulation(options: SimulationOptions = {}): Promise<Simulation> {
  await RAPIER.init();

  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = LENGTH_UNIT;
  world.integrationParameters.contact_natural_frequency = CONTACT_FREQUENCY;

  const track = options.track ?? firstTrack;
  const start = options.marbleStart ?? track.start;
  const mazeBall = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  const marble = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y, start.z)
      .setAngularDamping(ROLLING_DAMPING),
  );
  const marbleCollider = world.createCollider(
    RAPIER.ColliderDesc.ball(MARBLE_RADIUS)
      .setDensity(STEEL_DENSITY)
      .setFriction(0.3)
      .setRestitution(0.4),
    marble,
  );
  const shellContact = createShellContact(world, mazeBall);

  const trackContact = createTrackContact(world, mazeBall, marbleCollider, track);

  const handling = createHandling();

  const pose = (): SimulationState => ({
    orientation: { ...mazeBall.rotation() },
    marble: {
      position: { ...marble.translation() },
      velocity: { ...marble.linvel() },
      orientation: { ...marble.rotation() },
    },
    progress: trackContact.follow(marble.translation()),
  });

  let unspent = 0;
  let previous = pose();
  let current = previous;

  function step() {
    const { x, y, z } = marble.translation();
    const velocity = marble.linvel();
    // Aim at where the marble is about to be, so a fast one meets the curve there.
    shellContact.follow({
      x: x + velocity.x * STEP,
      y: y + velocity.y * STEP,
      z: z + velocity.z * STEP,
    });
    mazeBall.setNextKinematicRotation(handling.advance(STEP));
    world.step();
    previous = current;
    current = pose();
  }

  return {
    turn: handling.turn,
    advance(elapsed) {
      if (elapsed > LONGEST_FRAME) return;
      unspent += elapsed;
      // The tolerance keeps rounding from pushing a due step into the next call.
      while (unspent >= STEP - 1e-9) {
        step();
        unspent -= STEP;
      }
    },
    state() {
      const t = Math.min(1, Math.max(0, unspent / STEP));
      return {
        orientation: slerp(previous.orientation, current.orientation, t),
        marble: {
          position: lerp(previous.marble.position, current.marble.position, t),
          velocity: lerp(previous.marble.velocity, current.marble.velocity, t),
          orientation: slerp(previous.marble.orientation, current.marble.orientation, t),
        },
        progress: { ...current.progress },
      };
    },
  };
}
