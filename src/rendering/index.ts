import {
  Color,
  Group,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { Quat, SimulationState } from "../simulation";
import { IDENTITY, conjugate, fromRotationVector, multiply, rotate, subtract } from "../simulation/vector";
import type { Track } from "../track";
import { createConfetti } from "./confetti";
import { createFloorShadow } from "./floor-shadow";
import { createMarble } from "./marble";
import { LEVELS, createAdjuster } from "./quality";
import { OUTER_RADIUS, createShell } from "./shell";
import { createKeyLight, photographStudio } from "./studio";
import { createRing } from "./ring";
import type { SeeThroughStyle } from "./see-through";
import { COLORS, type PreparedTrack } from "./prepare";
import { createTrackModel } from "./track";
import { createFraming } from "./framing";
import { createZoom } from "./zoom";

const FIELD_OF_VIEW = 25;
/** Share of the window's shorter side that the shell fills in the opening view. */
const FILL = 0.78;

export interface View {
  canvas: HTMLCanvasElement;
  /**
   * Draw one moment of the simulation, fitted to the canvas's present size on the page.
   * `elapsed` is the seconds since the last call, by which the zoom eases and quality is judged.
   * `eye` is how the player's eye is turned: from the page's axes to the scene's.
   */
  draw(state: SimulationState, elapsed: number, eye?: Quat): void;
  /** Ask for a view this many times larger, within its range. */
  zoom(factor: number): void;
  /** The shell's present radius on screen, in CSS pixels. */
  shellRadius(): number;
  /** Where the shell's centre is on screen, in CSS pixels from the middle of the canvas, y down. */
  shellCentre(): { x: number; y: number };
  /** Let confetti fall, as when the marble has settled in the finish cup. */
  celebrate(): void;
  /** Take away any confetti at once, for a new start. */
  clearConfetti(): void;
  /** Show the marble another way where track hides it. */
  setSeeThrough(style: SeeThroughStyle): void;
  /** Show another maze ball, in its opening view. Draw it right away, or the canvas is blank. */
  setTrack(track: Track, prepared: PreparedTrack): void;
  /** How much detail is drawn at present, in words, for tuning. */
  quality(): string;
}

export interface ViewOptions {
  /** Keep to this one of the LEVELS of quality, instead of adjusting it to how long frames take. */
  level?: number | undefined;
  /** How to show the marble where track hides it. */
  seeThrough?: SeeThroughStyle | undefined;
  /** The track worked out beforehand, or it is done here. */
  prepared?: PreparedTrack | undefined;
}

/** Throws when the browser cannot provide WebGL. */
export function createView(firstTrack: Track, options: ViewOptions = {}): View {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;

  const scene = new Scene();
  scene.background = new Color(0xffffff);
  let studio = photographStudio(renderer);
  scene.environment = studio;
  scene.environmentIntensity = 0.55;
  const key = createKeyLight();
  const floorShadow = createFloorShadow();
  scene.add(key, floorShadow.object);

  // Everything that turns with the maze ball. Lights stay fixed to the room.
  const mazeBall = new Group();
  let track = firstTrack;
  let style = options.seeThrough;
  let shell = createShell(studio, !!track.ring);
  let trackModel = createTrackModel(track, style, options.prepared);
  mazeBall.add(shell, trackModel.group);
  const ringFor = ({ ring }: Track) => (ring ? createRing(new Color(COLORS[ring])) : null);
  let ring = ringFor(track);
  if (ring) mazeBall.add(ring.object);
  scene.add(mazeBall);

  const marble = createMarble();
  scene.add(marble.object);
  let companion = trackModel.companion;
  if (companion) scene.add(companion);

  const confetti = createConfetti(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  scene.add(confetti.object);

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 500);

  let zoom = createZoom();
  let framing = createFraming();
  let shift = { x: 0, y: 0 };
  /** Degrees by which the page is turned from upright, as far as can be told. */
  let pageAngle = 0;

  const adjuster = createAdjuster(LEVELS.length);
  let level = -1;
  let quality = LEVELS[0]!;
  let width = 0;
  let height = 0;
  let pixelRatio = 0;
  let distance = 0;
  let drawn = "";
  let compiled = false;
  /** Releases what the last maze ball was drawn with. */
  let discard = () => {};
  let framesSinceReflected = Infinity;
  let reflectionIsOld = true;

  function setLevel(next: number) {
    if (next === level) return;
    level = next;
    quality = LEVELS[level]!;
    marble.setReflectionSize(quality.reflectionSize);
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
  const chosenLevel = () => Math.min(LEVELS.length - 1, Math.max(0, options.level ?? adjuster.level()));
  setLevel(chosenLevel());

  // A phone may take the graphics memory back, mostly while the page is out of sight. Three
  // then uploads again whatever it was given, but not the pictures it drew by itself.
  canvas.addEventListener("webglcontextrestored", () => {
    studio = photographStudio(renderer);
    scene.environment = studio;
    mazeBall.remove(shell);
    shell = createShell(studio, !!track.ring);
    mazeBall.add(shell);
    drawn = "";
    framesSinceReflected = Infinity;
  });

  function fit() {
    const ratio = Math.min(window.devicePixelRatio, quality.maxPixelRatio);
    // Pointers are placed on the canvas, whose size can differ from the window's
    // while a phone's toolbar shows or hides. It has none while the page is hidden.
    const across = canvas.clientWidth || window.innerWidth;
    const down = canvas.clientHeight || window.innerHeight;
    if (width === across && height === down && pixelRatio === ratio) return;
    width = across;
    height = down;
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

  function setCompanion() {
    if (companion) scene.remove(companion);
    companion = trackModel.companion;
    if (companion) scene.add(companion);
  }

  function reflect() {
    const draw = () =>
      marble.reflect(renderer, scene, studio, [shell, floorShadow.object, confetti.object, ...(companion ? [companion] : [])]);
    trackModel.seeThrough.whileSolid(() => (ring ? ring.whileSolid(draw) : draw()));
  }

  return {
    canvas,
    draw(state, elapsed, eye = IDENTITY) {
      setLevel(chosenLevel());
      fit();
      camera.quaternion.copy(eye);
      camera.position.copy(rotate(eye, { x: 0, y: 0, z: distance }));
      // It falls down the window, wherever that looks from.
      const up = rotate(conjugate(eye), { x: 0, y: 1, z: 0 });
      if (Math.hypot(up.x, up.y) > 0.2) pageAngle = (Math.atan2(-up.x, up.y) * 180) / Math.PI;
      confetti.object.quaternion.copy(
        multiply(eye, fromRotationVector({ x: 0, y: 0, z: (pageAngle * Math.PI) / 180 })),
      );
      zoom.ease(elapsed);
      if (camera.zoom !== zoom.size()) {
        camera.zoom = zoom.size();
        camera.updateProjectionMatrix();
      }
      // Where the marble would be with the maze ball in the middle of the window.
      const seen = rotate(conjugate(eye), subtract(state.marble.position, camera.position));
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
      companion?.position.copy(state.marble.position);
      trackModel.shadeNear(state.marble.position);
      ring?.clearNear(state.marble.position);
      mazeBall.updateMatrixWorld();
      trackModel.seeThrough.update({
        eye: camera.position,
        marble: state.marble.position,
        fallen: state.progress.status === "fallen",
        elapsed,
      });
      confetti.follow(state.progress, elapsed, {
        distance,
        tangent: Math.tan((FIELD_OF_VIEW * Math.PI) / 360),
        aspect: camera.aspect,
        zoom: zoom.size(),
        shift,
        pageAngle,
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
      // A few seconds of confetti say nothing about how smoothly the game plays.
      if (!confetti.falling()) adjuster.frame(elapsed, moved);
      framesSinceReflected++;
      if (reflectionIsOld && framesSinceReflected >= quality.reflectionInterval) {
        reflect();
        reflectionIsOld = false;
        framesSinceReflected = 0;
      }
      if (!compiled) {
        compiled = true;
        trackModel.seeThrough.whileOpen(() => renderer.render(scene, camera));
      }
      renderer.render(scene, camera);
      discard();
      discard = () => {};
    },
    zoom: (factor) => zoom.by(factor),
    setTrack(next, prepared) {
      const [oldModel, oldRing, discardOlder] = [trackModel, ring, discard];
      // Only after the next drawing, so that the new one can take over its compiled shaders.
      discard = () => {
        discardOlder();
        oldModel.dispose();
        oldRing?.dispose();
      };
      mazeBall.remove(oldModel.group, shell);
      if (oldRing) mazeBall.remove(oldRing.object);
      if (!!track.ring !== !!next.ring) shell = createShell(studio, !!next.ring);
      track = next;
      trackModel = createTrackModel(track, style, prepared);
      trackModel.setShadowSamples(quality.shadowSamples);
      ring = ringFor(track);
      mazeBall.add(shell, trackModel.group);
      if (ring) mazeBall.add(ring.object);
      setCompanion();
      zoom = createZoom();
      framing = createFraming();
      confetti.clear();
      compiled = false;
      drawn = "";
      framesSinceReflected = Infinity;
    },
    setSeeThrough(next) {
      style = next;
      trackModel.setStyle(style);
      setCompanion();
      compiled = false;
      drawn = "";
    },
    shellRadius: () =>
      (Math.min(width, height) * FILL * zoom.size()) / 2,
    shellCentre: () => ({ x: (-shift.x * width) / 2, y: (shift.y * height) / 2 }),
    celebrate: () => confetti.celebrate(camera.aspect),
    clearConfetti: confetti.clear,
    quality: () => `quality ${level} of 0-${LEVELS.length - 1}, ${+pixelRatio.toFixed(2)} pixels per point`,
  };
}
