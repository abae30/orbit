import { type Color, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3 } from "three";
import { MARBLE_RADIUS } from "../dimensions";
import type { Vec3 } from "../simulation";
import { OUTER_RADIUS } from "./shell";

/** How far it reaches out from the shell, half its height, and how round its edges are. */
const BAND = { out: 1, half: 0.42, round: 0.16 };
/** It is moulded in this many lengths, with a fine groove between them, so deep. */
const LENGTHS = 10;
const GAP = 0.003;
const GROOVE = 0.03;

/** How solid it stays where the marble is right behind it, and just beside that. */
const OPACITY = { over: 0.42, beside: 0.6 };
/** Centimetres from the marble's middle, as the player sees it, beyond which it is solid. */
const REACH = 3.2;

/** GLSL for how solid the ring is at this pixel. */
const SOLIDITY = /* glsl */ `
  uniform vec3 marble;
  /** 0 for the whole ring as solid, as the marble reflects it. */
  uniform float clearing;
  float solidity() {
    vec3 spot = -vViewPosition;
    vec3 middle = (viewMatrix * vec4(marble, 1.0)).xyz;
    if (clearing < 0.5 || spot.z < middle.z) return 1.0;
    float aside = length(spot * (middle.z / spot.z) - middle);
    float over = mix(${OPACITY.over}, ${OPACITY.beside}, smoothstep(${(MARBLE_RADIUS * 0.85).toFixed(3)}, ${(MARBLE_RADIUS * 1.5).toFixed(3)}, aside));
    return mix(over, 1.0, smoothstep(${(MARBLE_RADIUS * 1.5).toFixed(3)}, ${REACH.toFixed(3)}, aside));
  }
`;

export interface OuterRing {
  object: Group;
  /** Say where in the room the marble is, for the ring turns translucent in front of it. */
  clearNear(marble: Vec3): void;
  /** Calls `draw` with all of it solid. */
  whileSolid(draw: () => void): void;
  dispose(): void;
}

/** The solid band around the outside of the shell, where a player's hands go. */
export function createRing(color: Color): OuterRing {
  const inner = OUTER_RADIUS - 0.05;
  const outer = OUTER_RADIUS + BAND.out;
  const corner = (y: number, from: number) =>
    [0, 22.5, 45, 67.5, 90].map((degrees) => {
      const a = ((from + degrees) * Math.PI) / 180;
      return new Vector2(outer - BAND.round + BAND.round * Math.cos(a), y + BAND.round * Math.sin(a));
    });
  const profile = [
    new Vector2(inner, -BAND.half),
    ...corner(BAND.round - BAND.half, -90),
    // A shallow step along its outer face, as where a mould parts.
    new Vector2(outer, -0.03),
    new Vector2(outer - 0.05, 0),
    new Vector2(outer, 0.03),
    ...corner(BAND.half - BAND.round, 0),
    new Vector2(inner, BAND.half),
  ];
  const uniforms = { marble: { value: new Vector3(0, 1000, 0) }, clearing: { value: 1 } };
  const made = (clear: boolean) => {
    // It is outside the shell, so unlike the track it may be `transparent`: it is drawn over the shell's picture of the inside.
    const material = new MeshStandardMaterial({ color, roughness: 0.3, transparent: clear, depthWrite: !clear });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", `${SOLIDITY}\nvoid main() {`)
        .replace(
          "#include <color_fragment>",
          `float solid_ = solidity();\n${clear ? "if (solid_ > 0.996) discard;\ndiffuseColor.a = solid_;" : "if (solid_ <= 0.996) discard;"}`,
        );
    };
    material.customProgramCacheKey = () => `ring ${clear}`;
    return material;
  };
  const material = made(false);
  const clear = made(true);
  const ring = new Group();
  const turn = (2 * Math.PI) / LENGTHS;
  const geometry = new LatheGeometry(profile, 16, 0, turn - GAP);
  for (let i = 0; i < LENGTHS; i++) {
    const length = new Mesh(geometry, material);
    length.rotation.y = i * turn;
    length.castShadow = length.receiveShadow = true;
    ring.add(length);
  }
  // The bottom of the grooves, or the white page would shine through.
  const middle = (inner + outer) / 2;
  const within = profile.map(({ x, y }) => new Vector2(x - Math.sign(x - middle) * GROOVE, y - Math.sign(y) * GROOVE));
  const grooves = new Mesh(new LatheGeometry(within, 160), material);
  ring.add(grooves);
  // In one piece, for the grooves would be slits of light.
  const over = new Mesh(new LatheGeometry(profile, 16 * LENGTHS), clear);
  over.receiveShadow = true;
  ring.add(over);
  return {
    object: ring,
    clearNear: (marble) => void uniforms.marble.value.copy(marble),
    whileSolid(draw) {
      uniforms.clearing.value = 0;
      draw();
      uniforms.clearing.value = 1;
    },
    dispose() {
      for (const each of [geometry, grooves.geometry, over.geometry, material, clear]) each.dispose();
    },
  };
}
