import {
  CubeCamera,
  type CubeTexture,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type Scene,
  SphereGeometry,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from "three";
import { MARBLE_RADIUS } from "../dimensions";
import type { SimulationState } from "../simulation";

/** Share of light that polished steel gives back, slightly less in blue. */
const STEEL = [0.68, 0.665, 0.645] as const;

export interface Marble {
  object: Mesh;
  move(marble: SimulationState["marble"]): void;
  /** Draw what surrounds the marble into its reflections, leaving out `hidden`. */
  reflect(renderer: WebGLRenderer, scene: Scene, studio: CubeTexture, hidden: readonly Object3D[]): void;
  setReflectionSize(size: number): void;
}

/**
 * A steel mirror. It shows a picture of its surroundings directly, instead of
 * through a physical material, which would filter every new picture for
 * roughnesses that polished steel does not have.
 */
export function createMarble(): Marble {
  let target = createTarget(1);
  const steel = new MeshBasicMaterial({ envMap: target.texture });
  steel.color.setRGB(...STEEL);
  // Stands in while the reflections are drawn. They are seen from inside it, so it does not show.
  const unseen = new MeshBasicMaterial();
  const object = new Mesh(new SphereGeometry(MARBLE_RADIUS, 64, 48), steel);
  object.castShadow = true;
  let camera = new CubeCamera(MARBLE_RADIUS * 0.8, 60, target);

  return {
    object,
    move({ position, orientation }) {
      object.position.copy(position);
      object.quaternion.copy(orientation);
    },
    reflect(renderer, scene, studio, hidden) {
      const background = scene.background;
      scene.background = studio;
      object.material = unseen;
      for (const each of hidden) each.visible = false;
      camera.position.copy(object.position);
      camera.update(renderer, scene);
      for (const each of hidden) each.visible = true;
      object.material = steel;
      scene.background = background;
    },
    setReflectionSize(size) {
      if (target.width === size) return;
      target.dispose();
      target = createTarget(size);
      camera = new CubeCamera(MARBLE_RADIUS * 0.8, 60, target);
      steel.envMap = target.texture;
    },
  };
}

function createTarget(size: number): WebGLCubeRenderTarget {
  return new WebGLCubeRenderTarget(size, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
}
