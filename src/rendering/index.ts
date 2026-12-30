import {
  Color,
  Group,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { Quat, SimulationState, Vec3 } from "../simulation";
import { conjugate, fromRotationVector, fromUpTo, multiply, rotate, subtract } from "../simulation/vector";
import type { Track } from "../track";
import { createFade } from "./fade";
import { createFloorShadow } from "./floor-shadow";
import { createMarble } from "./marble";
import { FULL_QUALITY, type Quality } from "./quality";
import { OUTER_RADIUS, createShell } from "./shell";
import { createKeyLight, photographStudio } from "./studio";
import { createTrackModel } from "./track";
import { createFraming } from "./framing";
import { createZoom } from "./zoom";

const FIELD_OF_VIEW = 25;
/** Share of the window's shorter side that the shell fills in the opening view. */
const FILL = 0.78;
/** Pieces fade while the view is larger than this multiple of the opening one. */
const FADES_ABOVE = 1.05;

/** How the screen is held in the room. */
export interface Held {
  /** Which way is up, as a unit vector in the axes of the simulation. */
  up: Vec3;
  /** Degrees by which the browser has turned the page on the screen. */
  pageAngle: number;
  /** Where the player has moved the viewpoint to. */
  orbit: { around: number; over: number; roll: number };
}

const UPRIGHT: Held = { up: { x: 0, y: 1, z: 0 }, pageAngle: 0, orbit: { around: 0, over: 0, roll: 0 } };

export interface View {
  canvas: HTMLCanvasElement;
  /**
   * Draw one moment of the simulation, fitted to the window's present size.
   * `elapsed` is the seconds since the last call, by which zoom and Fade ease.
   * `held` says how the phone is held, for the light to stay fixed to the room.
   */
  draw(state: SimulationState, elapsed: number, held?: Held): void;
  /** Ask for a view this many times larger, within a small range. */
  zoom(factor: number): void;
  /** The shell's present radius on screen, in CSS pixels. */
  shellRadius(): number;
  /** Where the shell's centre is on screen, in CSS pixels from the middle of the window, y down. */
  shellCentre(): { x: number; y: number };
  /** Change how much detail is drawn, from the next `draw`. Starts at FULL_QUALITY. */
  setQuality(quality: Readonly<Quality>): void;
}

/** Throws when the browser cannot provide WebGL. */
export function createView(track: Track): View {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;

  const scene = new Scene();
  scene.background = new Color(0xffffff);
  const studio = photographStudio(renderer);
  scene.environment = studio;
  scene.environmentIntensity = 0.55;
  const key = createKeyLight();
  const floorShadow = createFloorShadow();
  scene.add(key, floorShadow.object);

  // Everything that turns with the maze ball. Lights stay fixed to the room.
  const mazeBall = new Group();
  const shell = createShell(studio);
  const trackModel = createTrackModel(track);
  mazeBall.add(shell, trackModel.group);
  const fade = createFade(trackModel.pieces);
  scene.add(mazeBall);

  const marble = createMarble();
  scene.add(marble.object);

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 500);

  const zoom = createZoom();
  const framing = createFraming();
  let shift = { x: 0, y: 0 };

  let compiled = false;
  let quality = FULL_QUALITY;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  let distance = 0;
  let drawn = "";
  let framesSinceReflected = Infinity;
  let reflectionIsOld = true;

  function setQuality(next: Readonly<Quality>) {
    quality = next;
    marble.setReflectionSize(quality.reflectionSize);
    renderer.transmissionResolutionScale = quality.transmissionScale;
    trackModel.setShadowSamples(quality.shadowSamples);
    if (key.shadow.mapSize.width !== quality.shadowMapSize) {
      key.shadow.mapSize.setScalar(quality.shadowMapSize);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    // Draw everything again even if nothing has moved.
    drawn = "";
    framesSinceReflected = Infinity;
  }
  setQuality(quality);

  function fit() {
    const ratio = Math.min(window.devicePixelRatio, quality.maxPixelRatio);
    if (width === window.innerWidth && height === window.innerHeight && pixelRatio === ratio) return;
    width = window.innerWidth;
    height = window.innerHeight;
    pixelRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The outline of a sphere at distance d spans tan(asin(R / d)) of the view.
    const halfView = Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
    const outline = halfView * FILL * Math.min(1, camera.aspect);
    distance = OUTER_RADIUS / Math.sin(Math.atan(outline));
    camera.updateProjectionMatrix();
  }

  /** Faded pieces are still there, so the marble goes on reflecting them as they are. */
  function reflect() {
    fade.whileSolid(() =>
      marble.reflect(renderer, scene, studio, [shell, floorShadow.object]),
    );
  }

  return {
    canvas,
    draw(screenState, elapsed, { up, pageAngle, orbit } = UPRIGHT) {
      fit();
      // The scene is laid out in the room, so its light and floor stay put while
      // the camera and the maze ball are carried around together by the phone.
      const toRoom = conjugate(fromUpTo(up));
      // Going around the maze ball takes the studio along, so that it is well lit
      // against white from every side. Going over or under it does not.
      const around = fromRotationVector({ x: 0, y: orbit.around, z: 0 });
      const eye = multiply(fromRotationVector({ x: -orbit.over, y: 0, z: 0 }), toRoom);
      const state = inRoom(screenState, multiply(around, toRoom));
      const page = fromRotationVector({ x: 0, y: 0, z: (-pageAngle * Math.PI) / 180 - orbit.roll });
      camera.quaternion.copy(multiply(eye, page));
      camera.position.copy(rotate(eye, { x: 0, y: 0, z: distance }));
      zoom.ease(elapsed);
      if (camera.zoom !== zoom.size()) {
        camera.zoom = zoom.size();
        camera.updateProjectionMatrix();
      }
      // Where the marble would be with the maze ball in the middle of the window.
      const seen = rotate(conjugate(multiply(eye, page)), subtract(state.marble.position, camera.position));
      const reach = (-seen.z * Math.tan((FIELD_OF_VIEW * Math.PI) / 360)) / zoom.size();
      shift = framing.follow(
        { x: seen.x / (reach * camera.aspect), y: seen.y / reach },
        zoom.size(),
        elapsed,
      );
      // Sliding the picture, not the camera, keeps the player's angle as it is.
      camera.setViewOffset(width, height, (shift.x * width) / 2, (-shift.y * height) / 2, width, height);
      mazeBall.quaternion.copy(state.orientation);
      mazeBall.position.copy(state.position);
      trackModel.move(state.parts);
      floorShadow.follow(state.position);
      marble.move(state.marble);
      trackModel.shadeNear(state.marble.position);
      mazeBall.updateMatrixWorld();
      fade.update({
        eye: camera.position,
        marble: state.marble.position,
        zoomedIn: zoom.size() > FADES_ABOVE,
        elapsed,
      });

      // The whole state, so that anything that can move counts.
      const pose = JSON.stringify(state);
      const moved = pose !== drawn;
      drawn = pose;
      if (moved) {
        renderer.shadowMap.needsUpdate = true;
        // Stays set until redrawn, so skipped frames catch up after the last movement.
        reflectionIsOld = true;
      }
      framesSinceReflected++;
      if (reflectionIsOld && framesSinceReflected >= quality.reflectionInterval) {
        reflect();
        reflectionIsOld = false;
        framesSinceReflected = 0;
      }
      if (!compiled) {
        compiled = true;
        fade.whileReady(() => {
          reflect();
          renderer.render(scene, camera);
        });
      }
      renderer.render(scene, camera);
    },
    zoom: zoom.by,
    shellRadius: () =>
      (Math.min(window.innerWidth, window.innerHeight) * FILL * zoom.size()) / 2,
    shellCentre: () => ({ x: (-shift.x * width) / 2, y: (shift.y * height) / 2 }),
    setQuality,
  };
}

function inRoom(state: SimulationState, toRoom: Quat): SimulationState {
  const { position, velocity, orientation } = state.marble;
  return {
    ...state,
    orientation: multiply(toRoom, state.orientation),
    position: rotate(toRoom, state.position),
    marble: {
      position: rotate(toRoom, position),
      velocity: rotate(toRoom, velocity),
      orientation: multiply(toRoom, orientation),
    },
  };
}
