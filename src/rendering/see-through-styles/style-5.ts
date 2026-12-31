import type { MeshStandardMaterial } from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { SeeThroughStyle } from "../see-through";
import { LAYERS, createGatherer, layerUniforms, nearestBetween } from "./style-5-layers";

/** How much of its own color a layer keeps, by how far in front of the marble it is, in centimetres. */
const KEPT = { near: 0.8, far: 0.46, from: 1, to: 8 };
/** However many layers there are, this much of what is behind comes through them all. */
const LEAST_THROUGH = 0.13;
/**
 * Right over the marble the layers are only this dense, so that it shows well while what
 * is around it stays solid. That makes no hole, for only the marble is to be seen there.
 */
const OVER_MARBLE = 0.36;
/** From the marble's middle as the player sees it: all this clear up to the first, and solid from the second. */
const AREA = { clear: MARBLE_RADIUS * 1.1, solid: MARBLE_RADIUS * 5 };
/** Below this a spot counts as solid. */
const LEAST = "0.004";
/** How dark the marble's halo is on what lies behind it, and on the layers in front. */
const HALO = { behind: 0.55, front: 0.4 };

/** Dark plastic would swallow the marble, so it keeps this share of what others do. */
const DARK_SHARE = 0.6;

const f = (value: number) => value.toFixed(3);

/**
 * How far in front of the marble's middle a layer starts to clear, and is fully clear. Nearer
 * than usual, for a floor seen from below hides the marble that touches it.
 */
const AHEAD = { from: 0.5, full: 0.95 };

const OPTICS = /* glsl */ `
  float ahead(float gap) {
    return smoothstep(min(inFront.x, ${f(AHEAD.from)}), min(inFront.y, ${f(AHEAD.full)}), gap);
  }
  float asideOf(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    return length(spot * (middle.z / spot.z) - middle);
  }
  float clearness(vec3 spot) {
    float gap = spot.z - (viewMatrix * vec4(marble, 1.0)).z;
    return (1.0 - smoothstep(${f(AREA.clear)}, ${f(AREA.solid)}, asideOf(spot))) * ahead(gap);
  }
  /** How much a layer holds back, as densities add up. */
  float density(float gap) {
    float kept = mix(${f(KEPT.near)}, ${f(KEPT.far)}, smoothstep(${f(KEPT.from)}, ${f(KEPT.to)}, gap));
    return -log(1.0 - kept) * ahead(gap);
  }
`;

const COLORING = /* glsl */ `
  {
    vec3 spot = -vViewPosition;
    float gap = spot.z - (viewMatrix * vec4(marble, 1.0)).z;
    float slope = fwidth(gap);
    float aside = asideOf(spot);
    #ifdef PASS_
    float clear_ = clearness(spot);
    #if PASS_ == 1
    if (clear_ > ${LEAST}) discard;
    #else
    if (clear_ <= ${LEAST}) discard;
    vec4 here = layersHere();
    if (whichLayer(here, gap, slope) != layer) discard;
    float dense = density(gap) * min(1.0, ${f(-Math.log(LEAST_THROUGH))} / max(here.a, 0.001));
    float dark = 1.0 - smoothstep(0.05, 0.3, dot(vColor_.rgb, vec3(0.2126, 0.7152, 0.0722)));
    float over = 1.0 - smoothstep(${f(MARBLE_RADIUS * 0.88)}, ${f(MARBLE_RADIUS * 1.04)}, aside);
    dense *= mix(1.0, ${f(DARK_SHARE)}, dark) * mix(1.0, ${f(OVER_MARBLE)}, over);
    diffuseColor.a = 1.0 - clear_ * exp(-dense);
    // Deeper, or over the white page it would look washed out.
    float most = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
    diffuseColor.rgb *= mix(vec3(1.0), diffuseColor.rgb / max(most, 0.001), 0.6 * clear_);
    // And dark plastic glows a little in its own color, or the marble would be a dark spot on a dark part.
    totalEmissiveRadiance += dark * over * clear_ * (0.1 + 0.4 * vColor_.rgb / max(max(vColor_.r, vColor_.g), vColor_.b));
    // Fainter the further off the layer is.
    float ring = smoothstep(${f(MARBLE_RADIUS * 0.8)}, ${f(MARBLE_RADIUS * 1.1)}, aside)
      * (1.0 - smoothstep(${f(MARBLE_RADIUS * 1.1)}, ${f(MARBLE_RADIUS * 2.4)}, aside));
    diffuseColor.rgb *= 1.0 - ${f(HALO.front)} * ring * clear_ * (1.0 - smoothstep(1.0, 6.0, gap));
    #endif
    #endif
    // On what lies behind, and only as seen through what is in front.
    if (gap < 0.0 && aside < ${f(MARBLE_RADIUS * 3)}) {
      float covered = 1.0 - exp(-1.5 * layersHere().a);
      float halo = 1.0 - smoothstep(${f(MARBLE_RADIUS * 0.9)}, ${f(MARBLE_RADIUS * 3)}, aside);
      diffuseColor.rgb *= 1.0 - ${f(HALO.behind)} * covered * halo * smoothstep(0.0, 0.6, -gap);
    }
  }
`;

const NAME = "in front of the marble";

/** The clear plastic, but only one of its layers. */
function only(clear: MeshStandardMaterial, layer: 1 | 2 | 3): MeshStandardMaterial {
  const material = clear.clone();
  material.defines = { ...clear.defines };
  material.onBeforeCompile = (shader, renderer) => {
    clear.onBeforeCompile(shader, renderer);
    shader.uniforms.layer = { value: layer };
  };
  material.customProgramCacheKey = clear.customProgramCacheKey;
  if (layer === 3) material.name = NAME;
  else material.depthWrite = false;
  return material;
}

/**
 * What is in front tells how far: a layer close to the marble keeps most of its color, and
 * one far in front of it least. The marble darkens what lies behind it, and faintly what
 * is close in front. Layers are drawn from the marble outwards, so that they cover each other
 * as they should: the last one, the nearest of any between, and the front one.
 */
export const style: SeeThroughStyle = {
  name: "Depth",
  reach: AREA.solid,
  uniforms: layerUniforms,
  declarations: `${OPTICS}\n${LAYERS}\nuniform int layer;`,
  coloring: COLORING,
  materials: ({ clear, uniforms }) => [
    only(clear, 1),
    nearestBetween(uniforms, OPTICS, LEAST),
    only(clear, 2),
    only(clear, 3),
  ],
  companion: (uniforms) => createGatherer(uniforms, AREA.solid, OPTICS, LEAST, NAME),
};
