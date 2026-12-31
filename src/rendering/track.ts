import { BufferAttribute, BufferGeometry, Color, Group, type Material, Mesh, type Object3D, SRGBColorSpace, type Texture } from "three";
import type { Pose, Vec3 } from "../simulation";
import type { Track } from "../track";
import { createPlastic, createSurroundings } from "./plastic";
import { COLORS, type PreparedTrack, SIZES, prepareTrack } from "./prepare";
import { type Layers, type Moment, type SeeThrough, type SeeThroughStyle, createSeeThrough } from "./see-through";
import { STYLES } from "./see-through-styles";

/** Numbers are the plastic's own color, only a little deeper, or paler where it is dark already. */
function ink(color: Color): Color {
  const { h, s, l } = color.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  return new Color().setHSL(h, s * 0.85, l < 0.4 ? l + 0.08 : l * 0.8, SRGBColorSpace);
}

export interface TrackModel {
  group: Group;
  /** Place the moving parts, as the simulation's state gives them. */
  move(parts: readonly Pose[]): void;
  /** Say where in the room the marble is, for it shades what it lies on. */
  shadeNear(marble: Vec3): void;
  setShadowSamples(count: number): void;
  /** Clears what hides the marble from the player. */
  readonly seeThrough: SeeThrough;
  /** What goes with the marble in the room, if the style has any such thing. */
  readonly companion: Object3D | null;
  /** Show the hidden marble another way. */
  setStyle(style: SeeThroughStyle): void;
  /** Release the graphics memory. Nothing else may be called afterwards. */
  dispose(): void;
}

export function createTrackModel(
  track: Track,
  firstStyle: SeeThroughStyle = STYLES[0]!,
  prepared: PreparedTrack = prepareTrack(track),
): TrackModel {
  const group = new Group();
  const parts = Array.from({ length: prepared.parts }, () => new Group());
  if (parts.length > 0) group.add(...parts);
  const surroundings = createSurroundings();
  const finishes = prepared.pieces.map(({ color: name, number, from, to, seams }) => {
    const color = new Color(COLORS[name]);
    return { color, number: number && { ...number, ink: ink(color) }, from, to, seams, metal: name === "steel" };
  });
  const meshes = prepared.regions.map(({ key, part, values, indices }) => {
    const geometry = new BufferGeometry();
    for (const [name, size] of Object.entries(SIZES)) geometry.setAttribute(name, new BufferAttribute(values[name]!, size));
    geometry.setIndex(new BufferAttribute(indices, 1));
    const mesh = new Mesh(geometry);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `track around ${key}`;
    onlyThroughTheShell(mesh);
    (part === null ? group : parts[part]!).add(mesh);
    return mesh;
  });

  let discard = () => {};
  function dress(style: SeeThroughStyle) {
    discard();
    const plastics = createPlastic(surroundings, finishes, style);
    const { uniforms } = plastics;
    const dressing = style.dress?.({ meshes, pieces: prepared.pieces }, { clear: plastics.clear, uniforms });
    const extra = dressing ? [] : style.materials({ clear: plastics.clear, uniforms });
    const layers = meshes.map((mesh, i): Layers => {
      mesh.material = plastics.whole;
      const again: Object3D[] = dressing ? [dressing.layers[i]!] : extra.map((material, i) => {
        const layer = new Mesh(mesh.geometry, material);
        // After everything solid, the marble included.
        layer.renderOrder = 10 + i;
        layer.receiveShadow = true;
        layer.visible = false;
        onlyThroughTheShell(layer);
        return layer;
      });
      mesh.clear();
      for (const layer of again) layer.visible = false;
      if (again.length > 0) mesh.add(...again);
      return {
        solid: mesh,
        open(on) {
          mesh.material = on ? plastics.solid : plastics.whole;
          for (const layer of again) layer.visible = on;
        },
      };
    });
    const materials = new Set<Material>([plastics.whole, plastics.solid, plastics.clear, ...extra]);
    discard = () => {
      dressing?.dispose();
      for (const material of materials) material.dispose();
      (uniforms.finishes!.value as Texture).dispose();
    };
    const seeThrough = createSeeThrough(layers, surroundings, style.reach, dressing?.update);
    return {
      companion: style.companion?.(uniforms) ?? null,
      seeThrough: {
        ...seeThrough,
        update(moment: Moment) {
          seeThrough.update(moment);
          style.update?.(moment, uniforms);
        },
      },
    };
  }
  let dressed = dress(firstStyle);
  return {
    group,
    get seeThrough() {
      return dressed.seeThrough;
    },
    get companion() {
      return dressed.companion;
    },
    setStyle(style) {
      dressed = dress(style);
    },
    dispose() {
      discard();
      for (const { geometry } of meshes) geometry.dispose();
    },
    move(poses) {
      poses.forEach(({ position, orientation }, i) => {
        parts[i]!.position.copy(position);
        parts[i]!.quaternion.copy(orientation);
      });
    },
    shadeNear(marble) {
      surroundings.marble.value.copy(marble);
    },
    setShadowSamples(count) {
      surroundings.shadowSamples.value = count;
    },
  };
}

/**
 * Leaves a mesh out of the last pass, straight onto the canvas. The shell's near side
 * covers it there with its own picture of everything inside, taken from an earlier
 * pass, so all that work would never be seen.
 */
function onlyThroughTheShell(mesh: Mesh) {
  mesh.onBeforeRender = (renderer) => {
    if (renderer.getRenderTarget() === null) mesh.geometry.setDrawRange(0, 0);
  };
  mesh.onAfterRender = () => mesh.geometry.setDrawRange(0, Infinity);
}
