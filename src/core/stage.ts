import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Half the height of the view, in scene units, at the depth where the core sits. */
export const VIEW_HALF_HEIGHT = 4.3;

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** One invalid pixel would be smeared into a black block by the glow, so clean the picture before it. */
const CLEAN_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
    gl_FragColor = vec4(clamp(c, 0.0, 40.0), 1.0);
  }`;

/** Rolls off the brightest parts, converts to sRGB and adds a little noise to hide banding. */
const OUTPUT_FRAGMENT = /* glsl */ `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
    c = mix(c, 1.0 - exp(-(c - 0.6) / 0.4) * 0.4, step(0.6, c));
    c = mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c));
    float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(c + (n - 0.5) / 110.0, 1.0);
  }`;

const fullscreenPass = (fragmentShader: string) =>
  new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader,
  });

/** The renderer, camera, light and glow. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 4, 40);
  width = 1;
  height = 1;
  /** Phones and narrow windows: the core sits above the text and the glow is off. */
  small = false;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;

  // Drops to 1 if the machine is too slow, and goes back if that did not help.
  private maxPixelRatio = 1.75;
  private frameTime = 0;
  private trial: { ratio: number; frameTime: number; startedAt: number } | null = null;
  private tuned = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.localClippingEnabled = true;

    this.scene.background = new THREE.Color('#08080a');
    this.scene.environment = this.studioLight();
    const key = new THREE.DirectionalLight('#fff0d8', 1);
    key.position.set(-4, 6, 8);
    this.scene.add(key);
    this.camera.position.z = 15;

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.3, 1);
    for (const t of [
      this.bloom.renderTargetBright,
      ...this.bloom.renderTargetsHorizontal,
      ...this.bloom.renderTargetsVertical,
    ])
      t.texture.type = THREE.HalfFloatType;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(fullscreenPass(CLEAN_FRAGMENT));
    this.composer.addPass(this.bloom);
    this.composer.addPass(fullscreenPass(OUTPUT_FRAGMENT));

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  render() {
    this.bloom.enabled = !this.small;
    this.composer.render();
  }

  /** Converts a place in the scene (at the core's depth) to pixels on the page. */
  toScreen(x: number, y: number): [number, number] {
    return [
      ((x / (VIEW_HALF_HEIGHT * this.camera.aspect) + 1) / 2) * this.width,
      ((1 - y / VIEW_HALF_HEIGHT) / 2) * this.height,
    ];
  }

  tuneQuality(now: number, dt: number) {
    this.frameTime = this.frameTime * 0.97 + dt * 0.03;
    if (this.tuned || now < 5000) return;
    if (!this.trial) {
      if (this.frameTime > 0.026) {
        this.trial = { ratio: this.maxPixelRatio, frameTime: this.frameTime, startedAt: now };
        this.maxPixelRatio = 1;
        this.resize();
      } else if (now > 15000) this.tuned = true;
    } else if (now - this.trial.startedAt > 2000) {
      this.tuned = true;
      if (this.frameTime > this.trial.frameTime * 0.8) {
        this.maxPixelRatio = this.trial.ratio;
        this.resize();
      }
    }
  }

  private resize() {
    this.width = innerWidth;
    this.height = innerHeight;
    this.small = this.width <= 860;
    const ratio = Math.min(devicePixelRatio || 1, this.small ? 1.5 : this.maxPixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  /** A few bright panels in a dark room, so the metal has something to reflect. */
  private studioLight() {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#0b0b0f');
    const panel = (color: string, power: number, x: number, y: number, z: number, w: number, h: number) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(power),
          side: THREE.DoubleSide,
        }),
      );
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    panel('#fff3dc', 5, -5, 7, 5, 7, 3);
    panel('#ffffff', 5, 8, 2, 4, 2, 9);
    panel('#bfefff', 5, -8, -3, 3, 2, 7);
    panel('#ffb347', 3, 2, -8, 2, 9, 2);
    panel('#ffe9cf', 1.7, 1, 2, 9, 8, 6);
    return new THREE.PMREMGenerator(this.renderer).fromScene(room, 0.03).texture;
  }
}
