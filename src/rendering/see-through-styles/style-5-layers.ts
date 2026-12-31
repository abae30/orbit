import {
  AddEquation,
  type Camera,
  CustomBlending,
  FrontSide,
  HalfFloatType,
  type IUniform,
  MaxEquation,
  Mesh,
  NearestFilter,
  Object3D,
  OneFactor,
  type PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

/** Gaps, in centimetres, are kept as this less the gap too, for the larger one wins. More than the shell is wide. */
const FARTHEST = 24;
/** Canvas pixels by which the picture grows, so that it is not made anew for each step of the zoom. */
const GROWTH = 128;

export type Uniforms = Record<string, IUniform>;

export const layerUniforms = (): Uniforms => ({
  /** For each pixel near the marble, the track in front of it: see `gathering` below. */
  layers: { value: null },
  layersFrom: { value: new Vector2() },
  /** 1 while the picture above holds for what is being drawn. */
  layersKnown: { value: 0 },
});

/** GLSL to read the picture. */
export const LAYERS = /* glsl */ `
  uniform highp sampler2D layers;
  uniform vec2 layersFrom;
  uniform float layersKnown;

  /** The gap of the front layer, the gap of the last one before the marble taken from ${FARTHEST}, and all their density. */
  vec4 layersHere() {
    ivec2 at = ivec2(floor(gl_FragCoord.xy - layersFrom));
    ivec2 size = textureSize(layers, 0);
    if (layersKnown < 0.5 || at.x < 0 || at.y < 0 || at.x >= size.x || at.y >= size.y) return vec4(0.0);
    return texelFetch(layers, at, 0);
  }

  /** 1 for the last layer before the marble, 3 for the one nearest the player, 2 for any between. */
  int whichLayer(vec4 here, float gap, float slope) {
    float slack = 0.04 + min(1.5 * slope, 0.3);
    // A lone layer counts as the last, so that the edge of another, which covers only part of the pixel, goes over it.
    if (gap < ${FARTHEST.toFixed(1)} - here.g + slack) return 1;
    if (gap > here.r - slack) return 3;
    return 2;
  }
`;

const VERTEX = /* glsl */ `
  varying vec3 vSpot;
  void main() {
    vec4 spot = modelViewMatrix * vec4(position, 1.0);
    vSpot = spot.xyz;
    gl_Position = projectionMatrix * spot;
  }
`;

/**
 * Draws the clear track into the picture of layers. `optics` is GLSL with
 * `float clearness(vec3 spot)` and `float density(float gap)`.
 */
function gathering(uniforms: Uniforms, optics: string, least: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vSpot;
      uniform vec3 marble;
      uniform vec3 inFront;
      ${optics}
      void main() {
        if (clearness(vSpot) <= ${least}) discard;
        float gap = vSpot.z - (viewMatrix * vec4(marble, 1.0)).z;
        gl_FragColor = vec4(gap, ${FARTHEST.toFixed(1)} - gap, 0.0, density(gap));
      }
    `,
    side: FrontSide,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    // The most of each gap, and the sum of the densities.
    blendEquation: MaxEquation,
    blendEquationAlpha: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });
}

/** Draws nothing, but keeps all but the nearest of the layers between the first and the last from being drawn. */
export function nearestBetween(uniforms: Uniforms, optics: string, least: string): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vSpot;
      uniform vec3 marble;
      uniform vec3 inFront;
      ${optics}
      ${LAYERS}
      void main() {
        float gap = vSpot.z - (viewMatrix * vec4(marble, 1.0)).z;
        float slope = fwidth(gap);
        if (clearness(vSpot) <= ${least} || whichLayer(layersHere(), gap, slope) != 2) discard;
        gl_FragColor = vec4(1.0);
      }
    `,
    side: FrontSide,
    colorWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
}

/**
 * Takes the picture of layers at the start of each frame. It must be done before anything
 * is drawn, for a phone is slow to leave a picture half way and come back to it.
 * `name` is that of the material on the meshes to gather.
 */
export function createGatherer(uniforms: Uniforms, reach: number, optics: string, least: string, name: string): Object3D {
  const gatherer = new Object3D();
  const material = gathering(uniforms, optics, least);
  const own = new Scene();
  own.matrixWorldAutoUpdate = false;
  let copies: { of: Object3D; copy: Mesh }[] = [];
  let target: WebGLRenderTarget | null = null;
  const canvas = new Vector2();
  const middle = new Vector3();

  function gather(renderer: WebGLRenderer, camera: PerspectiveCamera) {
    let any = false;
    for (const { of, copy } of copies) any = (copy.visible = of.visible) || any;
    uniforms.layersKnown!.value = any ? 1 : 0;
    if (!any) return;
    renderer.getDrawingBufferSize(canvas);
    middle.copy(uniforms.marble!.value as Vector3).applyMatrix4(camera.matrixWorldInverse);
    // A little more than the reach, for away from the middle of the view it looks larger.
    const across = ((reach * 1.1 * camera.projectionMatrix.elements[5]!) / -middle.z) * canvas.y + 8;
    middle.applyMatrix4(camera.projectionMatrix);
    const size = Math.ceil(across / GROWTH) * GROWTH;
    if (!target) {
      target = new WebGLRenderTarget(size, size, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
      });
      uniforms.layers!.value = target.texture;
    } else if (target.width < size || target.width > size * 2) {
      target.setSize(size, size);
    }
    const width = target.width;
    const x = Math.round(((middle.x + 1) / 2) * canvas.x - width / 2);
    const y = Math.round(((middle.y + 1) / 2) * canvas.y - width / 2);
    (uniforms.layersFrom!.value as Vector2).set(x, y);
    // The same pixels as on the canvas, of which only those around the marble are kept.
    target.viewport.set(-x, -y, canvas.x, canvas.y);
    const alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    // It must not be read while it is drawn.
    uniforms.layers!.value = null;
    renderer.render(own, camera);
    uniforms.layers!.value = target.texture;
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
  }

  const before = (renderer: WebGLRenderer, _: Scene, camera: Camera) => {
    // The marble's reflections see the track as it is.
    if (renderer.getRenderTarget() !== null) uniforms.layersKnown!.value = 0;
    else gather(renderer, camera as PerspectiveCamera);
  };
  let scene: Scene | null = null;

  gatherer.addEventListener("added", () => {
    scene = gatherer.parent as Scene;
    copies = [];
    scene.traverse((it) => {
      if (!(it instanceof Mesh) || it.material.name !== name) return;
      const copy = new Mesh(it.geometry, material);
      copy.matrixAutoUpdate = false;
      copy.matrixWorldAutoUpdate = false;
      copy.matrixWorld = it.matrixWorld;
      copies.push({ of: it, copy });
    });
    own.add(...copies.map(({ copy }) => copy));
    scene.onBeforeRender = before as unknown as Scene["onBeforeRender"];
  });
  gatherer.addEventListener("removed", () => {
    if (scene) scene.onBeforeRender = () => {};
    scene = null;
    own.clear();
    copies = [];
    material.dispose();
    target?.dispose();
    target = null;
  });
  return gatherer;
}
