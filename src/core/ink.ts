import * as THREE from 'three';
import { TAU, type Point } from '../util';

const COLORS = {
  blue: new THREE.Color('#6fd3ff'),
  gold: new THREE.Color('#ffae3b'),
  red: new THREE.Color('#ff3a2a'),
  white: new THREE.Color('#fff3df'),
};
export type Ink = keyof typeof COLORS;
export type Path = (u: number) => Point;

const MAX_DOTS = 700;
const MAX_BARS = 1400;

/** A curve from a to c that bends towards b. */
export const curve =
  (a: Point, b: Point, c: Point): Path =>
  (u) => {
    const mix = (i: 0 | 1) => (1 - u) * (1 - u) * a[i] + 2 * u * (1 - u) * b[i] + u * u * c[i];
    return [mix(0), mix(1)];
  };

/**
 * Draws with light in a flat space around the core: x to the right, y up, and the core's own edge
 * about 3.4 from the centre. Nothing is kept: each frame starts with clear() and draws everything again.
 */
export class Pen {
  readonly group = new THREE.Group();
  private readonly dots: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly helper = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    this.dots = this.instances(MAX_DOTS, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.22, '#fff');
      g.addColorStop(0.34, '#777');
      g.addColorStop(1, '#000');
      return g;
    });
    this.bars = this.instances(MAX_BARS, 4, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 32);
      g.addColorStop(0, '#000');
      g.addColorStop(0.36, '#555');
      g.addColorStop(0.5, '#fff');
      g.addColorStop(0.64, '#555');
      g.addColorStop(1, '#000');
      return g;
    });
  }

  clear() {
    this.dots.count = this.bars.count = 0;
  }

  /** Sends this frame's drawing to the graphics card. */
  flush() {
    for (const mesh of [this.dots, this.bars]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  dot([x, y]: Point, radius: number, ink: Ink, alpha = 1) {
    this.stamp(this.dots, MAX_DOTS, x, y, 0, radius * 4, radius * 4, ink, alpha);
  }

  line([x, y]: Point, [x2, y2]: Point, width: number, ink: Ink, alpha = 1) {
    const angle = Math.atan2(y2 - y, x2 - x);
    const length = Math.hypot(x2 - x, y2 - y);
    this.stamp(this.bars, MAX_BARS, (x + x2) / 2, (y + y2) / 2, angle, length, width * 3, ink, alpha);
  }

  arc(radius: number, from: number, to: number, width: number, ink: Ink, alpha = 1, [x, y]: Point = [0, 0]) {
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 0.09));
    const at = (i: number): Point => {
      const a = from + ((to - from) * i) / steps;
      return [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
    };
    for (let i = 0; i < steps; i++) this.line(at(i), at(i + 1), width, ink, alpha);
  }

  circle(radius: number, width: number, ink: Ink, alpha = 1, centre: Point = [0, 0]) {
    this.arc(radius, 0, TAU, width, ink, alpha, centre);
  }

  /** A bright point with a tail, `u` of the way along a path. */
  comet(path: Path, u: number, radius: number, ink: Ink, alpha = 1, tail = 0.2) {
    if (u <= 0 || u >= 1 + tail) return;
    for (let i = 0; i < 14; i++) {
      const at = u - (tail * i) / 14;
      if (at < 0 || at > 1) continue;
      const k = 1 - i / 14;
      this.dot(path(at), radius * (0.35 + 0.65 * k), i ? ink : 'white', alpha * (i ? k * k * 0.75 : 1.6));
    }
  }

  /** Sparks thrown from a point, `age` seconds ago. */
  spray(
    age: number,
    [x, y]: Point,
    ink: Ink,
    count: number,
    direction: number,
    spread: number,
    speed: number,
  ) {
    if (age < 0 || age > 0.95) return;
    const travelled = (1 - Math.exp(-age * 3.2)) / 1.7;
    for (let i = 0; i < count; i++) {
      const angle = direction + (((i * 0.618) % 1) - 0.5) * spread;
      const distance = speed * (0.25 + 0.75 * ((i * 0.733) % 1)) * travelled;
      const place: Point = [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance - age * age * 0.6];
      this.dot(place, 0.045 * (1 - age), ink, 1.5 * (1 - age));
    }
  }

  /** A ring that grows and fades, `age` seconds after it started. */
  ripple(age: number, centre: Point, ink: Ink, radius: number, seconds: number) {
    const u = age / seconds;
    if (u <= 0 || u >= 1) return;
    this.circle(radius * (1 - (1 - u) ** 3), 0.04 * (1 - u) + 0.012, ink, 1.4 * (1 - u), centre);
  }

  private stamp(
    mesh: THREE.InstancedMesh,
    max: number,
    x: number,
    y: number,
    angle: number,
    width: number,
    height: number,
    ink: Ink,
    alpha: number,
  ) {
    if (alpha <= 0.01 || mesh.count >= max) return;
    this.helper.position.set(x, y, 0);
    this.helper.rotation.z = angle;
    this.helper.scale.set(width, height, 1);
    this.helper.updateMatrix();
    mesh.setMatrixAt(mesh.count, this.helper.matrix);
    mesh.setColorAt(mesh.count++, this.color.copy(COLORS[ink]).multiplyScalar(alpha));
  }

  private instances(
    max: number,
    width: number,
    height: number,
    fill: (ctx: CanvasRenderingContext2D) => CanvasGradient,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = fill(ctx);
    ctx.fillRect(0, 0, width, height);
    const mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(canvas),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
      max,
    );
    mesh.setColorAt(0, new THREE.Color());
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }
}
