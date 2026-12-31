import {
  CustomBlending,
  DataTexture,
  FloatType,
  FrontSide,
  Mesh,
  type MeshStandardMaterial,
  Object3D,
  RGBAFormat,
  ShaderMaterial,
  SrcColorFactor,
  ZeroFactor,
} from "three";
import { MARBLE_RADIUS } from "../../dimensions";
import type { Dressing, SeeThroughStyle } from "../see-through";
import { createFades, createLookout, depthSeen, partsOf, runsOf, solidity, sortParts } from "./style-2-parts";

/** How strongly a part colors what is behind it, for how solid it looks. */
const TINT = 1.1;

/**
 * GLSL for whether the marble itself is right behind a spot, from 0 to 1. Steel is gray, and all the
 * track is colored: if it keeps more of its gray it stands out, with the part before it as even as ever.
 */
const ON_MARBLE = /* glsl */ `
  float onMarble(vec3 spot) {
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    float aside = length(spot * (middle.z / spot.z) - middle);
    return (1.0 - smoothstep(${(MARBLE_RADIUS * 0.97).toFixed(3)}, ${(MARBLE_RADIUS * 1.03).toFixed(3)}, aside)) * step(middle.z, spot.z);
  }
`;
/** How much less of a part's color, and of the part, lies over the marble than over all else. */
const SPARED = { tint: 0.9, part: 0.62 };

/** How open to the light a spot is, from 0 to 1, below which it is inside other plastic, and from which it is not. */
const BURIED = "0.02, 0.1";

/**
 * For the plastic's shader. `solidities` has how solid each piece looks at present, how much it colors what
 * is behind it, and how far behind its nearest surface one sees more of the track, in centimetres.
 */
const DECLARATIONS = /* glsl */ `
  uniform highp sampler2D solidities;
  ${ON_MARBLE}
`;

const COLORING = /* glsl */ `
  #ifdef PASS_
  float solid_ = texelFetch(solidities, ivec2(int(vPiece + 0.5), 0), 0).r;
  #if PASS_ == 1
  if (solid_ < 1.0) discard;
  #else
  // Nothing hides the inside of a clear part, so leave out what is buried in it, where no light comes.
  // While it is all but solid its depth hides that already, and dark corners must not open.
  float bare_ = mix(1.0, smoothstep(${BURIED}, vSeen.a), min(1.0, 4.0 * (1.0 - solid_)));
  if (solid_ >= 1.0 || bare_ <= 0.0) discard;
  // Light that goes through leaves less shade, or it would look gray.
  totalEmissiveRadiance += diffuseColor.rgb * 0.08 * (1.0 - solid_);
  #endif
  #endif
`;

/** Clear plastic is seen through more of itself where it turns away, so its edges stay firmer. */
const FINISHING = /* glsl */ `
  #if defined(PASS_) && PASS_ == 2
  {
    float grazing = 1.0 - abs(dot(normal, normalize(vViewPosition)));
    gl_FragColor.a = mix(solid_, 1.0, 0.5 * grazing * grazing * grazing);
    // None of this at once, or the marble would jump out as the part begins to fade.
    float spared = min(1.0, 2.0 * (1.0 - solid_)) * onMarble(-vViewPosition);
    gl_FragColor.a *= bare_;
    gl_FragColor.a *= 1.0 - ${SPARED.part.toFixed(2)} * spared;
  }
  #endif
`;

/**
 * Colors what is behind a part, as clear colored plastic does. Without it the white of the page
 * would come through and wash the part's own color out.
 */
function createTint(uniforms: Record<string, { value: unknown }>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { marble: uniforms.marble!, finishes: uniforms.finishes!, solidities: uniforms.solidities! },
    vertexShader: /* glsl */ `
      attribute float piece;
      uniform highp sampler2D finishes;
      uniform highp sampler2D solidities;
      attribute vec4 seen;
      flat varying vec3 vTint;
      varying vec3 vSpot;
      varying float vOpen;
      void main() {
        vOpen = seen.a;
        int which = int(piece + 0.5);
        vec3 color = texelFetch(finishes, ivec2(0, which), 0).rgb;
        vec3 pure = color / max(max(color.r, color.g), color.b);
        vTint = mix(vec3(1.0), pure, texelFetch(solidities, ivec2(which, 0), 0).g);
        vSpot = (modelViewMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      flat varying vec3 vTint;
      varying vec3 vSpot;
      varying float vOpen;
      uniform vec3 marble;
      ${ON_MARBLE}
      void main() { gl_FragColor = vec4(mix(vec3(1.0), vTint, smoothstep(${BURIED}, vOpen) * (1.0 - ${SPARED.tint.toFixed(2)} * onMarble(vSpot))), 1.0); }
    `,
    side: FrontSide,
    depthWrite: false,
    // Never `transparent`, or it would vanish where it is seen through the shell.
    blending: CustomBlending,
    blendSrc: ZeroFactor,
    blendDst: SrcColorFactor,
  });
}

/**
 * Draws nothing, but keeps what is well behind a part from being drawn after it. A part that is all but solid
 * hides its own far side and the parts beyond it, and lets them through from near to far as it clears.
 * Were they all there at once, they would pop up when it starts and vanish when it ends.
 */
function createDepth(uniforms: Record<string, { value: unknown }>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { solidities: uniforms.solidities! },
    vertexShader: /* glsl */ `
      attribute float piece;
      uniform highp sampler2D solidities;
      void main() {
        vec4 spot = modelViewMatrix * vec4(position, 1.0);
        // Straight away from the eye, so that it stays where it is on the screen. Never by nothing,
        // or it would hide the nearest surface too.
        spot.xyz *= 1.0 + (0.01 + texelFetch(solidities, ivec2(int(piece + 0.5), 0), 0).b) / length(spot.xyz);
        gl_Position = projectionMatrix * spot;
      }
    `,
    fragmentShader: "void main() { gl_FragColor = vec4(1.0); }",
    side: FrontSide,
    colorWrite: false,
  });
}

function dress(
  { meshes, pieces }: Parameters<NonNullable<SeeThroughStyle["dress"]>>[0],
  { clear, uniforms }: { clear: MeshStandardMaterial; uniforms: Record<string, { value: unknown }> },
): Dressing {
  const parts = partsOf(pieces);
  const count = Math.max(...parts) + 1;
  const runs = runsOf(meshes, parts);
  const look = createLookout(meshes, runs, count);
  const fades = createFades(count);
  const solidities = new Float32Array(pieces.length * 4);
  const texture = new DataTexture(solidities, pieces.length, 1, RGBAFormat, FloatType);
  uniforms.solidities!.value = texture;

  const depth = createDepth(uniforms);
  const tint = createTint(uniforms);
  // Parts reach through one another, so none may keep what is behind it from being drawn.
  clear.depthWrite = false;
  // Half of what is seen through is another part, so grain in soft shadows hardly shows.
  const prepare = clear.onBeforeCompile;
  clear.onBeforeCompile = (shader, renderer) => {
    prepare.call(clear, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("uniform int shadowSamples;", "const int shadowSamples = 6;");
  };
  // Each part is drawn by itself, the furthest first, so that all of them show.
  const layers = meshes.map(() => new Object3D());
  const drawn = runs.map((run) => {
    const { geometry } = meshes[run.mesh]!;
    const thrice = [depth, tint, clear].map((material) => {
      const layer = new Mesh(geometry, material);
      layer.receiveShadow = true;
      layer.onBeforeRender = (renderer) => {
        // Straight onto the canvas, the shell covers it (see track.ts).
        const seen = renderer.getRenderTarget() !== null && fades.way[run.part]! > 0;
        geometry.setDrawRange(run.start, seen ? run.count : 0);
      };
      layer.onAfterRender = () => geometry.setDrawRange(0, Infinity);
      layers[run.mesh]!.add(layer);
      return layer;
    });
    return { ...run, thrice };
  });

  /** How far in front of the marble each part was when it last hid it. */
  const ahead = new Float32Array(count);
  /** The parts, the furthest from the eye first, as they are drawn. */
  const order = Array.from(ahead.keys());
  let first = true;
  return {
    layers,
    update({ eye, marble, elapsed }) {
      const hiding = look(eye, marble);
      fades.update(hiding, elapsed);
      const { way } = fades;
      hiding.forEach(({ share }, part) => {
        if (share > 0) ahead[part] = hiding[part]!.ahead;
      });
      const smooth = Array.from(way, (t) => t * t * (3 - 2 * t));
      const faded = solidity(smooth.reduce((sum, t) => sum + t, 0));
      parts.forEach((part, piece) => {
        solidities[piece * 4] = 1 - (1 - faded) * smooth[part]!;
        solidities[piece * 4 + 1] = TINT * faded * smooth[part]!;
        solidities[piece * 4 + 2] = depthSeen(way[part]!);
      });
      texture.needsUpdate = true;
      sortParts(order, way, ahead);
      const rank = new Map(order.map((part, i) => [part, i]));
      const open = meshes.map(() => false);
      for (const { mesh, part, thrice } of drawn) {
        if (way[part]! > 0) open[mesh] = true;
        thrice.forEach((layer, i) => {
          // All are there for the first frame, when everything is made ready.
          layer.visible = first || (way[part]! > 0 && (i > 0 || way[part]! < 1));
          layer.renderOrder = 10 + 3 * rank.get(part)! + i;
        });
      }
      first = false;
      return open;
    },
    dispose() {
      depth.dispose();
      tint.dispose();
      texture.dispose();
    },
  };
}

/** The whole part that hides the marble turns clear, evenly from seam to seam, and solid again once it does not. */
export const style: SeeThroughStyle = {
  name: "Whole part",
  reach: 0,
  uniforms: () => ({ solidities: { value: null } }),
  declarations: DECLARATIONS,
  coloring: COLORING,
  finishing: FINISHING,
  materials: () => [],
  dress,
};
