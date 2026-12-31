import RAPIER from "@dimforge/rapier3d-compat";
import { MARBLE_RADIUS } from "../dimensions";
import { type Opening, type Track, buildTrack } from "../track";
import { firstTrack } from "../track/first-track";
import { createHandling } from "./handling";
import { createMovingParts } from "./moving-parts";
import { resistRolling } from "./rolling";
import { createShellContact } from "./shell-contact";
import { type Progress, createTrackContact } from "./track-contact";
import {
  IDENTITY,
  scale,
  type Pose,
  type Quat,
  type Vec3,
  length,
  lerp,
  rotate,
  slerp,
  subtract,
} from "./vector";

export type { Progress } from "./track-contact";
export type { Pose, Quat, Vec3 } from "./vector";

/**
 * Positions are in centimetres and seconds, in screen axes: x right, y up,
 * z towards the viewer, with the origin at the centre of the shell when it is not being shaken.
 */
export interface SimulationState {
  /** How the maze ball's own axes, in which the track is described, are turned. */
  orientation: Quat;
  /** Where shaking has shifted the shell's centre to. The origin when at rest. */
  position: Vec3;
  marble: {
    position: Vec3;
    velocity: Vec3;
    orientation: Quat;
  };
  /**
   * How each of the track's moving parts has moved from its starting pose, in the
   * maze ball's own axes: turn its shape by the orientation, then add the position.
   */
  parts: Pose[];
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
   * Jolt the maze ball from centre, after which it springs back by itself. The
   * vector is the shift it peaks at, in centimetres and screen axes, up to a
   * limit. The marble feels it only through what it touches.
   */
  shake(push: Vec3): void;
  /**
   * Move time forward by the seconds that passed since the last call. Physics
   * runs in fixed increments; a long pause, such as a hidden tab, is discarded.
   */
  advance(elapsed: number): void;
  /**
   * Set the acceleration that everything loose feels, in cm/s² and screen axes:
   * gravity, and with it the jolts of a phone being shaken. Up to a limit.
   */
  pull(acceleration: Vec3): void;
  /**
   * Put the marble back, still, in the furthest scoop that it has been in, with the
   * maze ball held for that, forgetting everything that was under way. From the very
   * start instead if asked, or once the track is finished.
   */
  reset(fromStart?: boolean): void;
  /** A snapshot of the present moment. */
  state(): SimulationState;
  /** Release the engine's memory. Nothing else may be called afterwards. */
  end(): void;
}

export interface SimulationOptions {
  /** Defaults to the first track. */
  track?: Track;
  /** Where the marble is released, in the maze ball's own axes. Defaults to the track's start. */
  marbleStart?: Vec3;
}

/** Physics always moves in steps of this length, whatever the display does. */
const STEP = 1 / 480;
/** A gap longer than this, in seconds, is a pause and not a slow frame. */
const LONGEST_FRAME = 0.25;
const GRAVITY = 981;
/** The hardest the marble can be pulled. More, and it could be thrown through the track. */
const MAX_PULL = 2.5 * GRAVITY;
/**
 * Tells the engine the typical size of things, which sets its tolerances. At 10
 * the marble feels a mesh's next facet too early and never settles on the track.
 */
const LENGTH_UNIT = 2;
/** Contact stiffness in hertz. Softer lets the marble sink in, and fast hits push through. */
const CONTACT_FREQUENCY = 200;
const STEEL_DENSITY = 7.8;
/** Slows fast rolling, as air and the plastic giving way do. */
const ROLLING_DAMPING = 1.5;

export async function createSimulation(options: SimulationOptions = {}): Promise<Simulation> {
  await RAPIER.init();

  let pulled: Vec3 = { x: 0, y: -GRAVITY, z: 0 };
  const track = options.track ?? firstTrack;
  const start: Opening = { ...track, start: options.marbleStart ?? track.start };
  let from = start;
  let attempt = begin(track, from);
  return {
    turn: (rotation) => attempt.turn(rotation),
    shake: (push) => attempt.shake(push),
    advance: (elapsed) => attempt.advance(elapsed),
    state: () => attempt.state(),
    end: () => attempt.end(),
    pull(acceleration) {
      const size = length(acceleration);
      pulled = size > MAX_PULL ? scale(acceleration, MAX_PULL / size) : { ...acceleration };
      attempt.pull(pulled);
    },
    reset(fromStart = false) {
      const finished = attempt.state().progress.status === "finished";
      from = fromStart || finished ? start : (attempt.reached() ?? from);
      attempt.end();
      attempt = begin(track, from);
      attempt.pull(pulled);
    },
  };
}

interface Attempt extends Omit<Simulation, "reset"> {
  /** The furthest scoop that the marble has been in, if it is any but the one where it began or one before. */
  reached(): Opening | null;
}

/**
 * One go at the track, from its start or a later scoop. Reset throws it away and begins another,
 * so whatever is created or remembered in here needs no resetting of its own.
 */
function begin(track: Track, from: Opening): Attempt {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  world.timestep = STEP;
  world.lengthUnit = LENGTH_UNIT;
  world.integrationParameters.contact_natural_frequency = CONTACT_FREQUENCY;

  const opening = from.opening ?? IDENTITY;
  const start = rotate(opening, from.start);
  const mazeBall = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setRotation(opening),
  );
  const marble = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y, start.z)
      .setAngularDamping(ROLLING_DAMPING)
      // Meet surfaces up to a marble's width ahead instead of sinking in first.
      // The engine's other kind (setCcdEnabled) stays off: it holds the marble at
      // the moment of impact while the track moves on, and so lets it pass through.
      .setSoftCcdPrediction(2 * MARBLE_RADIUS),
  );
  const marbleCollider = world.createCollider(
    RAPIER.ColliderDesc.ball(MARBLE_RADIUS)
      .setDensity(STEEL_DENSITY)
      .setFriction(0.3)
      .setRestitution(0.4),
    marble,
  );
  const shellContact = createShellContact(world, mazeBall);

  const built = buildTrack(track.sections);
  const trackContact = createTrackContact(world, mazeBall, marbleCollider, built);
  const movingParts = createMovingParts(world, mazeBall, built.parts);

  const handling = createHandling(opening);

  const pose = (): SimulationState => {
    const parts = movingParts.poses();
    return {
      orientation: { ...mazeBall.rotation() },
      position: { ...mazeBall.translation() },
      marble: {
        position: { ...marble.translation() },
        velocity: { ...marble.linvel() },
        orientation: { ...marble.rotation() },
      },
      parts,
      progress: trackContact.follow(marble.translation(), parts),
    };
  };

  const later = track.later ?? [];
  const beganAt = later.findIndex((scoop) => scoop === from);
  let furthest = beganAt;

  let unspent = 0;
  let previous = pose();
  let current = previous;

  function step() {
    const held = handling.advance(STEP);
    // Told nothing while it is still, the engine lets a resting marble sleep.
    if (moves(mazeBall, held)) {
      mazeBall.setNextKinematicRotation(held.orientation);
      mazeBall.setNextKinematicTranslation(held.position);
    }
    const { x, y, z } = marble.translation();
    const velocity = marble.linvel();
    // Aim at where the marble is about to be, so a fast one meets the curve there.
    shellContact.follow(
      {
        x: x + velocity.x * STEP,
        y: y + velocity.y * STEP,
        z: z + velocity.z * STEP,
      },
      held.position,
    );
    world.step();
    const surface = trackContact.touching();
    if (surface) resistRolling(marble, surface, length(world.gravity), STEP);
    previous = current;
    current = pose();
    // Only its own scoop counts for a stretch: a falling marble may land on any part of the track.
    const { status, step } = current.progress;
    if (status === "on-track") furthest = Math.max(furthest, later.findIndex((scoop) => scoop.step === step));
  }

  return {
    turn: handling.turn,
    shake: handling.shake,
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
        position: lerp(previous.position, current.position, t),
        marble: {
          position: lerp(previous.marble.position, current.marble.position, t),
          velocity: lerp(previous.marble.velocity, current.marble.velocity, t),
          orientation: slerp(previous.marble.orientation, current.marble.orientation, t),
        },
        parts: current.parts.map((part, i) => ({
          position: lerp(previous.parts[i]!.position, part.position, t),
          orientation: slerp(previous.parts[i]!.orientation, part.orientation, t),
        })),
        progress: { ...current.progress },
      };
    },
    pull(acceleration) {
      const { x, y, z } = world.gravity;
      if (length(subtract(acceleration, { x, y, z })) < 1e-6) return;
      world.gravity = { ...acceleration };
      // Anything asleep would not notice.
      world.bodies.forEach((body) => {
        if (body.isDynamic()) body.wakeUp();
      });
    },
    reached: () => (furthest > beganAt ? later[furthest]! : null),
    end: () => world.free(),
  };
}

/** Whether a pose differs from the body's present one by more than rounding. */
function moves(body: RAPIER.RigidBody, to: Pose): boolean {
  const { x, y, z } = body.rotation();
  const turned = subtract(to.orientation, { x, y, z });
  return length(turned) > 1e-6 || length(subtract(to.position, body.translation())) > 1e-6;
}
