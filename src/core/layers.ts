import * as THREE from 'three';
import { TAU } from '../util';

export const GLOW = '#a8ecff';

/** Where a part belongs, and the random place it flies in from. */
export interface Part {
  object: THREE.Object3D;
  home: THREE.Vector3;
  homeTurn: THREE.Quaternion;
  away: THREE.Vector3;
  awayTurn: THREE.Quaternion;
  delay: number;
}

/**
 * Every layer exists twice: a see-through blueprint and real metal. A scan line moves up through it
 * and swaps one for the other. `built` is how far the scan has got, from 0 to 1.
 */
export interface Layer {
  group: THREE.Group;
  parts: Part[];
  lights: THREE.MeshBasicMaterial[];
  radius: number;
  /** Depth when the core is closed and when it is pulled apart. */
  closedZ: number;
  openZ: number;
  /** Turns per second, in radians. */
  spin: number;
  built: number;
  wanted: 0 | 1;
  startsAt: number;
  scan: Scan;
}

interface Scan {
  clip: THREE.Plane;
  hologram: THREE.ShaderMaterial;
  edges: THREE.ShaderMaterial;
  metals: THREE.Material[];
}

const metal = (color: string, metalness: number, roughness: number) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const steel = metal('#8d8a8c', 1, 0.32);
const gunmetal = metal('#2b2528', 1, 0.38);
const gold = metal('#f3a72e', 1, 0.24);
const red = metal('#c4121f', 0.75, 0.22);
const copper = metal('#d3733a', 1, 0.3);

const FULL = TAU - 0.0001;

/** A flat ring, or a piece of one, with softened edges. */
const ringPiece = (inner: number, outer: number, from: number, to: number, depth: number, bevel = 0.03) => {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, from, to, false);
  shape.absarc(0, 0, inner, to, from, true);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 22,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
};

class LayerBuilder {
  readonly group = new THREE.Group();
  readonly parts: Part[] = [];
  readonly lights: THREE.MeshBasicMaterial[] = [];

  add<T extends THREE.Object3D>(object: T): T {
    const angle = Math.random() * TAU;
    const distance = 7 + Math.random() * 7;
    this.parts.push({
      object,
      home: object.position.clone(),
      homeTurn: object.quaternion.clone(),
      away: new THREE.Vector3(
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
        (Math.random() - 0.3) * 10,
      ),
      awayTurn: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.random() * 5, Math.random() * 5, Math.random() * 5),
      ),
      delay: Math.random(),
    });
    this.group.add(object);
    return object;
  }

  mesh(geometry: THREE.BufferGeometry, material: THREE.Material) {
    return new THREE.Mesh(geometry, material);
  }

  light() {
    const material = new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false });
    this.lights.push(material);
    return material;
  }

  lightRing(radius: number, thickness = 0.022, z = 0) {
    const ring = this.mesh(new THREE.TorusGeometry(radius, thickness, 8, 120), this.light());
    ring.position.z = z;
    this.add(ring);
  }

  /** Calls `make` for each of `count` steps round a circle. */
  around(count: number, make: (angle: number, index: number) => THREE.Object3D) {
    for (let i = 0; i < count; i++) this.add(make((i / count) * TAU, i));
  }
}

const educationGear = (b: LayerBuilder) => {
  b.add(b.mesh(ringPiece(2.12, 2.42, 0, FULL, 0.34), steel));
  b.around(48, (angle, i) => {
    const tooth = b.mesh(new THREE.BoxGeometry(0.2, 0.15, 0.36), i % 4 ? steel : gold);
    tooth.position.set(Math.cos(angle) * 2.53, Math.sin(angle) * 2.53, 0);
    tooth.rotation.z = angle;
    return tooth;
  });
  b.lightRing(2.2, 0.022, 0.23);
};

const fintechCoils = (b: LayerBuilder) => {
  b.add(b.mesh(new THREE.TorusGeometry(1.42, 0.13, 16, 100), gunmetal));
  b.around(10, (angle) => {
    const coil = new THREE.Group();
    for (let k = -3; k <= 3; k++) {
      const turn = b.mesh(new THREE.TorusGeometry(0.19, 0.036, 8, 26), k % 3 ? copper : gold);
      const a = angle + k * 0.052;
      turn.position.set(Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0);
      turn.rotation.order = 'ZXY';
      turn.rotation.set(Math.PI / 2, 0, a);
      coil.add(turn);
    }
    return coil;
  });
  b.lightRing(1.19);
};

/** Returns the wire sphere in the middle, which keeps turning. */
const aiLens = (b: LayerBuilder) => {
  const lens = b.mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 6), b.light());
  lens.rotation.x = Math.PI / 2;
  b.add(lens);
  b.add(b.mesh(ringPiece(0.42, 0.56, 0, FULL, 0.3), gold));
  b.around(6, (angle) => {
    const claw = b.mesh(new THREE.BoxGeometry(0.26, 0.05, 0.16), gunmetal);
    claw.position.set(Math.cos(angle) * 0.38, Math.sin(angle) * 0.38, 0.1);
    claw.rotation.z = angle;
    return claw;
  });
  const sphere = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.44, 1)),
    new THREE.LineBasicMaterial({ color: '#ffffff' }),
  );
  sphere.position.z = 0.28;
  return b.add(sphere);
};

const performanceTurbine = (b: LayerBuilder) => {
  b.add(b.mesh(ringPiece(0.6, 0.68, 0, FULL, 0.2), steel));
  b.add(b.mesh(ringPiece(1.02, 1.1, 0, FULL, 0.2), steel));
  b.around(22, (angle, i) => {
    const blade = b.mesh(new THREE.BoxGeometry(0.38, 0.035, 0.3), i % 2 ? gold : steel);
    blade.position.set(Math.cos(angle) * 0.85, Math.sin(angle) * 0.85, 0);
    blade.rotation.order = 'ZXY';
    blade.rotation.set(0.75, 0, angle);
    return blade;
  });
  b.lightRing(1.06, 0.018, 0.14);
};

const securityLock = (b: LayerBuilder) => {
  b.around(8, (angle) => {
    const segment = new THREE.Group();
    segment.add(b.mesh(ringPiece(1.66, 2.04, angle + 0.05, angle + TAU / 8 - 0.05, 0.42, 0.04), gunmetal));
    for (const offset of [0.2, 0.58]) {
      const bolt = b.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 6), gold);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(angle + offset) * 1.85, Math.sin(angle + offset) * 1.85, 0.28);
      segment.add(bolt);
    }
    return segment;
  });
  b.lightRing(1.62, 0.02, 0.12);
};

const fullStackArmour = (b: LayerBuilder) => {
  b.around(8, (base, i) => {
    const angle = base + 0.2;
    const plate = new THREE.Group();
    plate.add(
      b.mesh(ringPiece(2.78, 3.42, angle + 0.035, angle + TAU / 8 - 0.035, 0.26, 0.05), i % 2 ? red : gold),
    );
    const slot = b.mesh(ringPiece(2.96, 3.06, angle + 0.14, angle + TAU / 8 - 0.14, 0.1, 0.01), gunmetal);
    slot.position.z = 0.17;
    plate.add(slot);
    return plate;
  });
  b.lightRing(2.7, 0.024, 0.05);
};

const HOLOGRAM_VERTEX = /* glsl */ `
  varying vec3 vNormal, vView;
  varying float vY, vWorldY;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec4 view = viewMatrix * world;
    vWorldY = world.y;
    vNormal = normalMatrix * normal;
    vView = -view.xyz;
    vY = view.y;
    gl_Position = projectionMatrix * view;
  }`;
const HOLOGRAM_FRAGMENT = /* glsl */ `
  varying vec3 vNormal, vView;
  varying float vY, vWorldY;
  uniform float time, scanY, power;
  void main() {
    if (vWorldY < scanY) discard;
    float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
    float lines = 0.72 + 0.28 * sin(vY * 60.0 - time * 3.0);
    float edge = exp(-(vWorldY - scanY) * 14.0);
    vec3 blue = vec3(0.08, 0.5, 0.95) * (pow(rim, 1.6) * 0.85 + 0.09) * lines * power;
    gl_FragColor = vec4(blue + vec3(1.6, 1.25, 0.7) * edge, 1.0);
  }`;
const EDGE_VERTEX = /* glsl */ `
  varying float vWorldY;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldY = world.y;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const EDGE_FRAGMENT = /* glsl */ `
  varying float vWorldY;
  uniform float scanY;
  void main() {
    if (vWorldY < scanY) discard;
    gl_FragColor = vec4(0.025, 0.23, 0.5, 1.0);
  }`;

const HIDDEN = -99;

function addBlueprint(group: THREE.Group): Scan {
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), HIDDEN);
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const hologram = new THREE.ShaderMaterial({
    ...additive,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, scanY: { value: HIDDEN }, power: { value: 1 } },
    vertexShader: HOLOGRAM_VERTEX,
    fragmentShader: HOLOGRAM_FRAGMENT,
  });
  const edges = new THREE.ShaderMaterial({
    ...additive,
    uniforms: { scanY: hologram.uniforms.scanY },
    vertexShader: EDGE_VERTEX,
    fragmentShader: EDGE_FRAGMENT,
  });

  const solid: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) solid.push(o);
  });
  const clipped = new Map<THREE.Material, THREE.Material>();
  for (const mesh of solid) {
    const original = mesh.material as THREE.Material;
    if (!clipped.has(original)) {
      const copy = original.clone();
      copy.clippingPlanes = [clip];
      copy.side = THREE.DoubleSide;
      clipped.set(original, copy);
    }
    mesh.material = clipped.get(original)!;
    mesh.add(
      new THREE.Mesh(mesh.geometry, hologram),
      new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 35), edges),
    );
  }
  return { clip, hologram, edges, metals: [...clipped.values()] };
}

/** Moves the scan line to match how much of the layer is built. */
export function updateScan(layer: Layer, coreScale: number, seconds: number, power: number) {
  const { group, scan, built } = layer;
  const centre = group.matrixWorld.elements[13];
  const reach = layer.radius * coreScale * group.scale.x + 0.2;
  const y = built <= 0 ? HIDDEN : built >= 1 ? -HIDDEN : centre - reach + built * 2 * reach;
  scan.clip.constant = y;
  scan.hologram.uniforms.scanY.value = y;
  scan.hologram.uniforms.time.value = seconds;
  scan.hologram.uniforms.power.value = power;
  scan.hologram.visible = scan.edges.visible = built < 1;
  scan.metals.forEach((m) => (m.visible = built > 0));
}

/** The six layers, in the same order as the sections on the page. */
export function createLayers() {
  const layer = (
    build: (b: LayerBuilder) => unknown,
    radius: number,
    closedZ: number,
    openZ: number,
    spin: number,
  ): Layer => {
    const b = new LayerBuilder();
    build(b);
    const { group, parts, lights } = b;
    const scan = addBlueprint(group);
    return { group, parts, lights, radius, closedZ, openZ, spin, scan, built: 0, wanted: 0, startsAt: 0 };
  };

  let sphere!: THREE.LineSegments;
  const layers = [
    layer(educationGear, 2.65, -0.15, -2.1, 0.12),
    layer(fintechCoils, 1.65, 0.1, 0.84, -0.1),
    layer((b) => (sphere = aiLens(b)), 0.6, 0.35, 3.15, 0),
    layer(performanceTurbine, 1.15, 0.2, 2.0, 1.6),
    layer(securityLock, 2.1, -0.05, -0.74, -0.07),
    layer(fullStackArmour, 3.5, -0.3, -3.47, 0.05),
  ];
  return { layers, sphere };
}
