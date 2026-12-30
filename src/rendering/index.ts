import {
  Color,
  Group,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { SimulationState } from "../simulation";
import type { Track } from "../track";
import { createFade } from "./fade";
import { createFloorShadow } from "./floor-shadow";
import { createMarble } from "./marble";
import { FULL_QUALITY, type Quality } from "./quality";
import { OUTER_RADIUS, createShell } from "./shell";
import { createKeyLight, photographStudio } from "./studio";
import { createTrackModel } from "./track";
import { createZoom } from "./zoom";

const FIELD_OF_VIEW = 25;
/** Share of the window's shorter side that the shell fills in the opening view. */
const FILL = 0.78;
/** Pieces fade while the view is larger than this multiple of the opening one. */
const FADES_ABOVE = 1.05;

export interface View {
  canvas: HTMLCanvasElement;
  /**
   * Draw one moment of the simulation, fitted to the window's present size.
   * `elapsed` is the seconds since the last call, by which zoom and Fade ease.
   */
  draw(state: SimulationState, elapsed: number): void;
  /** Ask for a view this many times larger, within a small range. */
  zoom(factor: number): void;
  /** The shell's present radius on screen, in CSS pixels. */
  shellRadius(): number;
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

  let compiled = false;
  let quality = FULL_QUALITY;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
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
    camera.position.set(0, 0, OUTER_RADIUS / Math.sin(Math.atan(outline)));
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
    draw(state, elapsed) {
      fit();
      zoom.ease(elapsed);
      if (camera.zoom !== zoom.size()) {
        camera.zoom = zoom.size();
        camera.updateProjectionMatrix();
      }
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
    setQuality,
  };
}
