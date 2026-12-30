import {
  BackSide,
  Color,
  type CubeTexture,
  DirectionalLight,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from "three";
import { SHELL_RADIUS } from "../dimensions";

/** Where the shadow-casting light comes from: more from the front than the main soft box, so the near side is lit. */
const KEY = new Vector3(-0.52, 0.72, 0.62).normalize();

/**
 * Towards the main soft box. It is high up and a little behind, so that the shell
 * reflects it above the track in the opening view instead of over it.
 */
const SOFT_BOX = new Vector3(-0.45, 0.87, -0.19);

/**
 * A photo studio around the maze ball: a white sweep behind and below, three
 * soft boxes, a low strip, black flags at the sides to draw the edges of clear plastic,
 * and a dim room behind the camera. Straight behind the maze ball it is exactly 1,
 * the white of the page.
 */
const ROOM = /* glsl */ `
  varying vec3 vDirection;
  uniform vec3 softBox;

  /** How much of a rounded panel facing the middle of the room lies this way. */
  float panel(vec3 d, vec3 towards, vec2 halfSize, float corner, float edge) {
    vec3 c = normalize(towards);
    float ahead = dot(d, c);
    if (ahead <= 0.0) return 0.0;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0001), c));
    vec2 p = vec2(dot(d, right), dot(d, cross(c, right))) / ahead;
    vec2 q = abs(p) - halfSize + corner;
    float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
    // The fabric of a soft box is brightest in the middle.
    float glow = exp(-0.5 * dot(p / halfSize, p / halfSize));
    return smoothstep(edge, -edge, outside) * glow;
  }

  void main() {
    vec3 d = normalize(vDirection);
    float behind = smoothstep(-0.86, -0.95, d.z);
    float below = smoothstep(-0.1, -0.75, d.y);
    vec3 room = mix(vec3(0.14, 0.145, 0.155), vec3(0.42), smoothstep(0.1, 0.9, d.y));
    // A dim wall behind the camera, no brighter or it would veil the track, and the
    // dark to its sides shade it off towards the edge, which makes it look round.
    room = mix(room, vec3(0.36, 0.365, 0.37), smoothstep(0.1, 0.95, d.z));
    room = mix(room, vec3(1.0, 0.99, 0.98), below);
    room = mix(room, vec3(1.0), behind);
    float flags = panel(d, vec3(1.0, 0.05, -0.32), vec2(0.17, 1.6), 0.05, 0.05)
      + panel(d, vec3(-1.0, 0.05, -0.32), vec2(0.17, 1.6), 0.05, 0.05);
    room *= 1.0 - 0.93 * min(flags, 1.0);
    room += vec3(1.0, 0.985, 0.96) * 9.0 * panel(d, softBox, vec2(0.5, 0.33), 0.08, 0.035);
    room += vec3(0.95, 0.98, 1.0) * 3.5 * panel(d, vec3(1.0, 0.18, 0.12), vec2(0.1, 0.8), 0.08, 0.05);
    room += vec3(1.0) * 2.4 * panel(d, vec3(0.15, 1.0, -0.25), vec2(0.7, 0.45), 0.05, 0.12);
    // The low strip gives the bottom of the shell a glint from every side of the maze ball.
    room += vec3(1.0) * 3.0 * panel(d, vec3(0.42, -0.86, -0.28), vec2(0.7, 0.1), 0.08, 0.08);
    gl_FragColor = vec4(room, 1.0);
  }
`;

/** The studio's light as seen from the maze ball, sharp at its first mip level and blurrier at each next one. */
export function photographStudio(renderer: WebGLRenderer): CubeTexture {
  const room = new Mesh(
    new SphereGeometry(10, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      uniforms: { softBox: { value: SOFT_BOX } },
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: ROOM,
    }),
  );
  const studio = new Scene();
  studio.background = new Color(0x000000);
  studio.add(room);
  const generator = new PMREMGenerator(renderer);
  const light = generator.fromScene(studio, 0, 0.1, 100, { size: 1024 }).texture;
  generator.dispose();
  room.geometry.dispose();
  room.material.dispose();
  return light as CubeTexture;
}

/** The part of the studio's light that casts shadows inside the shell. */
export function createKeyLight(): DirectionalLight {
  const light = new DirectionalLight(0xfffaf2, 2.3);
  light.position.copy(KEY).multiplyScalar(40);
  light.castShadow = true;
  const reach = SHELL_RADIUS * 1.15;
  Object.assign(light.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: 40 - 1.2 * reach,
    far: 40 + 1.2 * reach,
  });
  light.shadow.radius = 3.5;
  light.shadow.bias = -0.0014;
  light.shadow.normalBias = 0.05;
  return light;
}
