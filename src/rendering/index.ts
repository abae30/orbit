import {
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MARBLE_RADIUS, SHELL_RADIUS } from "../dimensions";
import type { SimulationState } from "../simulation";
import type { Track } from "../track";
import { createTrackModel } from "./track";

const FIELD_OF_VIEW = 25;
/** Share of the window's shorter side that the shell fills. */
const FILL = 0.8;

export interface View {
  canvas: HTMLCanvasElement;
  /** Draw one moment of the simulation, fitted to the window's present size. */
  draw(state: SimulationState): void;
  /** The shell's radius on screen, in CSS pixels. */
  shellRadius(): number;
}

/** Throws when the browser cannot provide WebGL. */
export function createView(track: Track): View {
  const renderer = new WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;

  const scene = new Scene();
  scene.background = new Color(0xffffff);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  studio.dispose();
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(-10, 25, 20);
  scene.add(key);

  // Everything that turns with the maze ball. Lights stay fixed to the room.
  const mazeBall = new Group();
  const trackModel = createTrackModel(track);
  mazeBall.add(createShell(), trackModel.group);
  scene.add(mazeBall);

  const marble = new Mesh(
    new SphereGeometry(MARBLE_RADIUS, 48, 32),
    new MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.15 }),
  );
  scene.add(marble);

  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 500);

  let width = 0;
  let height = 0;
  let pixelRatio = 0;

  function fit() {
    const ratio = Math.min(window.devicePixelRatio, 2);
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
    camera.position.set(0, 0, SHELL_RADIUS / Math.sin(Math.atan(outline)));
    camera.updateProjectionMatrix();
  }

  return {
    canvas,
    draw(state) {
      fit();
      mazeBall.quaternion.copy(state.orientation);
      mazeBall.position.copy(state.position);
      trackModel.move(state.parts);
      marble.position.copy(state.marble.position);
      marble.quaternion.copy(state.marble.orientation);
      renderer.render(scene, camera);
    },
    shellRadius: () => (Math.min(window.innerWidth, window.innerHeight) * FILL) / 2,
  };
}

function createShell(): Group {
  const shell = new Group();
  const wall = new Mesh(
    new SphereGeometry(SHELL_RADIUS, 96, 64),
    new MeshPhysicalMaterial({
      color: 0x7f8f99,
      roughness: 0.05,
      envMapIntensity: 0.4,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  // The moulding join, which also makes turning visible on an empty shell.
  const seam = new Mesh(
    new TorusGeometry(SHELL_RADIUS, 0.04, 8, 192),
    new MeshStandardMaterial({ color: 0xaab4ba, roughness: 0.4 }),
  );
  seam.rotation.x = Math.PI / 2;
  shell.add(wall, seam);
  return shell;
}
