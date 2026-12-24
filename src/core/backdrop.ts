import * as THREE from 'three';
import { TAU, calm } from '../util';
import { GLOW } from './layers';

/** Blueprint blue at the start, warm gold once the layers are built. */
const COLD = { light: new THREE.Color('#0a3a66'), dust: new THREE.Color('#7fd0ff') };
const WARM = { light: new THREE.Color('#5a1610'), dust: new THREE.Color('#ffb35c') };

/** The thin display rings, the dust and the soft light behind the core. */
export class Backdrop {
  private readonly rings = new THREE.Group();
  private readonly ringMaterial = new THREE.LineBasicMaterial({
    color: GLOW,
    transparent: true,
    opacity: 0.6,
  });
  private readonly dustHome: Float32Array;
  private readonly dust: THREE.BufferAttribute;
  private readonly dustMaterial = new THREE.PointsMaterial({
    size: 0.035,
    color: COLD.dust,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  private readonly light: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    this.addTicks();
    this.addBows(4.15, [
      [0.2, 1.3],
      [2.3, 2.7],
      [3.4, 5.1],
    ]);
    this.addBows(4.4, [
      [1.6, 2.1],
      [5.3, 6.1],
    ]);

    const count = innerWidth <= 860 ? 220 : 620;
    this.dustHome = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustHome[i * 3] = (Math.random() - 0.5) * 22;
      this.dustHome[i * 3 + 1] = (Math.random() - 0.5) * 12;
      this.dustHome[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1;
    }
    this.dust = new THREE.BufferAttribute(this.dustHome.slice(), 3);
    const dustGeometry = new THREE.BufferGeometry().setAttribute('position', this.dust);

    this.light = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { color: { value: new THREE.Color() } },
        vertexShader: /* glsl */ `
          varying vec2 p;
          void main() {
            p = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 p;
          uniform vec3 color;
          void main() {
            float d = max(0.0, 1.0 - length(p));
            gl_FragColor = vec4(color * d * d, 1.0);
          }`,
      }),
    );
    this.light.position.z = -5;
    scene.add(this.rings, new THREE.Points(dustGeometry, this.dustMaterial), this.light);
  }

  /** `warmth` goes from 0 (all blueprint) to 1 (all metal). `pointer` is in scene units. */
  update(o: {
    now: number;
    dt: number;
    core: THREE.Object3D;
    scale: number;
    x: number;
    y: number;
    opacity: number;
    warmth: number;
    charge: number;
    pointer: { x: number; y: number };
  }) {
    this.rings.position.copy(o.core.position);
    this.rings.scale.setScalar(o.scale);
    this.rings.rotation.set(o.core.rotation.x * 0.6, o.core.rotation.y * 0.6, 0);
    this.ringMaterial.opacity = o.opacity;
    this.light.position.x = o.x;
    this.light.position.y = o.y;
    this.light.material.uniforms.color.value.copy(COLD.light).lerp(WARM.light, o.warmth);
    this.dustMaterial.color.copy(COLD.dust).lerp(WARM.dust, o.warmth);
    if (calm) return;

    const [ticks, inner, outer] = this.rings.children;
    ticks.rotation.z = o.now / 22000;
    inner.rotation.z = -o.now / 9000;
    outer.rotation.z = o.now / 6000;
    this.driftDust(o);
  }

  /** Dust floats up, moves away from the pointer, and is pulled in while the core charges. */
  private driftDust(o: {
    dt: number;
    x: number;
    y: number;
    charge: number;
    pointer: { x: number; y: number };
  }) {
    const home = this.dustHome;
    const place = this.dust.array as Float32Array;
    for (let i = 0; i < home.length; i += 3) {
      home[i + 1] += o.dt * 0.14;
      if (home[i + 1] > 6) home[i + 1] = -6;
      const px = home[i] - o.pointer.x;
      const py = home[i + 1] - o.pointer.y;
      const push = 0.9 * Math.exp(-(px * px + py * py) * 0.5);
      const cx = home[i] - o.x;
      const cy = home[i + 1] - o.y;
      const pull = o.charge * 0.75 * Math.exp(-(cx * cx + cy * cy) * 0.03);
      place[i] = home[i] + px * push - cx * pull;
      place[i + 1] = home[i + 1] + py * push - cy * pull;
    }
    this.dust.needsUpdate = true;
  }

  private addLines(points: number[]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    this.rings.add(new THREE.LineSegments(geometry, this.ringMaterial));
  }

  private addTicks() {
    const points: number[] = [];
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * TAU;
      const outer = 3.75 + (i % 15 ? 0.07 : 0.2);
      points.push(Math.cos(a) * 3.75, Math.sin(a) * 3.75, 0, Math.cos(a) * outer, Math.sin(a) * outer, 0);
    }
    this.addLines(points);
  }

  private addBows(radius: number, spans: [number, number][]) {
    const points: number[] = [];
    for (const [from, to] of spans)
      for (let strand = 0; strand < 3; strand++) {
        const r = radius + strand * 0.018;
        for (let a = from; a < to; a += 0.02)
          points.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a + 0.02) * r, Math.sin(a + 0.02) * r, 0);
      }
    this.addLines(points);
  }
}
