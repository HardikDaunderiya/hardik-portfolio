import './color';
import * as THREE from 'three';
import { scrollToElement } from '../ui/scroll';
import { sound } from '../ui/sound';
import { byId, calm, clamp01, lerp, smooth } from '../util';
import { ACTS, heartbeat } from './acts';
import { Backdrop } from './backdrop';
import { Pen } from './ink';
import { GLOW, createLayers, updateScan, type Layer } from './layers';
import { Stage, VIEW_HALF_HEIGHT } from './stage';

const NONE = -1;
const AI = 2;
/** The core stays open for this long when a section arrives, before its act begins. */
const OPENING = 1.55;
/** Where the callout line touches each layer. */
const CALLOUT_RADIUS = [2.5, 1.55, 0.5, 1.05, 1.95, 3.3];
/** The order in which the layers are built by "Suit up", from the middle outwards. */
const SUIT_UP_ORDER = [2, 3, 1, 4, 0, 5];

const easeOut = (t: number) => 1 - (1 - t) ** 4;

export function startCore() {
  const stage = new Stage(byId<HTMLCanvasElement>('scene'));
  const core = new THREE.Group();
  const { layers, sphere } = createLayers();
  layers.forEach((layer) => core.add(layer.group));
  stage.scene.add(core);
  const backdrop = new Backdrop(stage.scene);
  const pen = new Pen();
  stage.scene.add(pen.group);

  const waveMaterial = new THREE.MeshBasicMaterial({
    color: GLOW,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 160), waveMaterial);
  core.add(wave);

  // ---- page elements
  const sections = [...document.querySelectorAll<HTMLElement>('.area')];
  const jump = byId('jump');
  const links = [...jump.querySelectorAll('a')];
  const suit = byId('suit');
  const hold = byId('hold');
  const meter = hold.querySelector<HTMLElement>('.meter')!;
  const caption = byId('caption');
  const career = byId('career');
  const contact = byId('contact');
  const reticle = byId('reticle');
  const reticleLabel = reticle.querySelector('span')!;
  const callout = document.querySelector<SVGSVGElement>('#callout')!;
  const calloutLine = callout.querySelector('path')!;
  const calloutDot = callout.querySelector('circle')!;

  // ---- state
  let active = NONE;
  let hovered = NONE;
  let actTime = -OPENING;
  let previousActTime = -9;
  let captionText = '';
  let last = performance.now();
  let assembled = calm ? 1 : 0;
  let hasLanded = calm;
  let exploding = false;
  let open = 0;
  let x = 0;
  let y = 0;
  let scale = 1;
  let turnX = 0;
  let turnY = 0;
  let charge = 0;
  let holding = false;
  let boost = 0;
  let pulse = 0;
  let waveStart = -9999;
  const focus = layers.map(() => 0);
  const pointer = { x: 0, y: 0 };
  const reticleAt = { x: 0, y: 0, toX: 0, toY: 0, used: false };

  // ---- building layers
  const updateSuitLabel = () =>
    (suit.textContent = layers.every((l) => l.wanted) ? 'Back to blueprint' : 'Suit up');

  const build = (index: number, delay = 0) => {
    const layer = layers[index];
    if (layer.wanted) return;
    layer.wanted = 1;
    layer.startsAt = performance.now() + delay;
    setTimeout(
      () => {
        if (!layer.wanted) return;
        sound.build();
        links[index].classList.add('done');
      },
      calm ? 0 : delay,
    );
    updateSuitLabel();
  };
  const buildAll = () => SUIT_UP_ORDER.forEach((index, n) => build(index, n * 190));

  suit.addEventListener('click', () => {
    if (!layers.every((l) => l.wanted)) return buildAll();
    layers.forEach((l) => {
      l.wanted = 0;
      l.startsAt = 0;
    });
    links.forEach((l) => l.classList.remove('done'));
    updateSuitLabel();
  });

  // ---- pointing at and clicking layers
  const raycaster = new THREE.Raycaster();
  const groups = layers.map((l) => l.group);
  const layerUnder = (e: MouseEvent) => {
    if ((e.target as Element).closest('a,button,li,p,h1,h2,h3')) return NONE;
    const inPlainBands =
      contact.getBoundingClientRect().top > stage.height * 0.5 &&
      career.getBoundingClientRect().top < e.clientY;
    if (inPlainBands) return NONE;
    const at = new THREE.Vector2((e.clientX / stage.width) * 2 - 1, 1 - (e.clientY / stage.height) * 2);
    raycaster.setFromCamera(at, stage.camera);
    let hit: THREE.Object3D | null = raycaster.intersectObjects(groups, true)[0]?.object ?? null;
    while (hit && hit.parent !== core) hit = hit.parent;
    return hit ? groups.indexOf(hit as THREE.Group) : NONE;
  };

  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / stage.width - 0.5;
    pointer.y = e.clientY / stage.height - 0.5;
    if (e.pointerType !== 'mouse') return;
    hovered = holding ? NONE : layerUnder(e);
    document.body.style.cursor = hovered === NONE ? '' : 'pointer';
    reticleAt.toX = e.clientX;
    reticleAt.toY = e.clientY;
    reticleAt.used = true;
  });

  // A short click opens a layer. A long press charges the core, and letting go blows it apart.
  let pressedAt = 0;
  let wasLongPress = false;
  const press = () => {
    holding = true;
    pressedAt = performance.now();
  };
  const release = () => {
    if (!holding) return;
    holding = false;
    if (charge > 0.12) {
      exploding = true;
      assembled = calm ? 1 : 1 - 0.62 * charge;
      waveStart = performance.now();
      boost = charge * 1.6;
      sound.blast(charge);
    }
    wasLongPress = performance.now() - pressedAt > 260;
  };
  addEventListener('pointerdown', (e) => {
    wasLongPress = false;
    const onButton = (e.target as Element).closest('#hold');
    if (e.button === 0 && (onButton || (e.pointerType === 'mouse' && layerUnder(e) !== NONE))) press();
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('blur', release);
  hold.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press();
  });
  hold.addEventListener('keyup', release);
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('click', (e) => {
    const index = wasLongPress ? NONE : layerUnder(e);
    wasLongPress = false;
    if (index !== NONE) scrollToElement(sections[index]);
  });

  // ---- each frame
  const findActiveSection = () => {
    const middle = stage.height * 0.55;
    const now = sections.findIndex((s) => {
      const r = s.getBoundingClientRect();
      return r.top < middle && r.bottom > middle;
    });
    if (now === active) return;
    active = now;
    actTime = -OPENING;
    previousActTime = -9;
    links.forEach((link, i) => link.setAttribute('aria-current', String(i === active)));
    if (active === NONE) return;
    const link = links[active];
    jump.scrollTo({
      left: link.offsetLeft - stage.width / 2 + link.offsetWidth / 2,
      behavior: calm ? 'auto' : 'smooth',
    });
  };

  const assembleParts = (dt: number) => {
    if (calm) assembled = 1;
    else assembled = clamp01(assembled + dt * (exploding ? 0.75 : 0.42));
    if (assembled >= 1) {
      exploding = false;
      if (!hasLanded) {
        hasLanded = true;
        waveStart = performance.now();
        boost = 1;
      }
    }
    for (const { parts } of layers)
      for (const part of parts) {
        const t = easeOut(clamp01((assembled - part.delay * 0.45) / 0.55));
        part.object.position.lerpVectors(part.away, part.home, t);
        part.object.quaternion.slerpQuaternions(part.awayTurn, part.homeTurn, t);
      }
  };

  const placeCore = (k: number, atContact: boolean) => {
    const acting = active !== NONE;
    const isOpen = acting && !calm && actTime < -0.35;
    open = lerp(open, isOpen ? 1 : 0, k * 0.7);

    const [toX, toY, toScale] = stage.small
      ? acting
        ? [-0.25, 2, 0.4]
        : [0, 1.65, 0.44]
      : acting
        ? [2.5, 0.5, 0.72]
        : atContact
          ? [3.1, -0.1, 0.78]
          : [2.75, 0.45, 0.78];
    x = lerp(x, toX, k * 0.6);
    y = lerp(y, toY, k * 0.6);
    scale = lerp(scale, toScale, k * 0.6);

    const tiltX = acting ? 0.1 + 0.24 * open : 0.12;
    const tiltY = acting ? -0.24 + (active * 0.035 - 0.74) * open : -0.32;
    turnX = lerp(turnX, tiltX + pointer.y * 0.35, k * 0.6);
    turnY = lerp(turnY, tiltY + pointer.x * 0.5, k * 0.6);

    const shake = calm ? 0 : charge * charge * 0.05;
    core.position.set(x + (Math.random() - 0.5) * shake, y + (Math.random() - 0.5) * shake, 0);
    core.scale.setScalar(scale * (1 + pulse * 0.035));
    core.rotation.set(turnX, turnY, 0);
  };

  const updateLayer = (layer: Layer, i: number, now: number, dt: number, k: number) => {
    const acting = active !== NONE;
    focus[i] = lerp(focus[i], i === active || (!acting && i === hovered) ? 1 : 0, k);
    layer.group.position.z = lerp(layer.closedZ, layer.openZ, open) + (acting ? 0 : focus[i] * 0.5);
    layer.group.scale.setScalar(1 + focus[i] * (acting ? 0.13 : 0.03));
    if (!calm) {
      const isTurbine = layer.spin > 1;
      layer.group.rotation.z +=
        dt * (isTurbine ? layer.spin + boost * 14 : layer.spin * (1 + boost * 8 + charge * 14));
    }

    if (now >= layer.startsAt)
      layer.built = calm ? layer.wanted : clamp01(layer.built + (layer.wanted ? dt / 1.05 : -dt / 0.7));
    updateScan(layer, scale, now / 1000, 1 + focus[i] * 0.8 + charge);

    const centre = i === AI ? 1.1 * assembled + 0.12 * Math.sin(now / 500) : 0;
    const pulseShare = i === AI ? 1.7 : i === active ? 1.5 : 0.35;
    const glow =
      (0.45 + 0.55 * layer.built) * assembled +
      focus[i] * 1.8 +
      boost * 1.5 +
      pulse * pulseShare +
      charge * 2.2 +
      centre;
    layer.lights.forEach((m) => m.color.set(GLOW).multiplyScalar(glow));
  };

  const beat = (at: number, strength: number, pitch: number) => {
    if (previousActTime >= at || actTime < at) return;
    pulse = Math.max(pulse, strength);
    sound.tone(pitch, pitch * 0.5, 0.22, 0.2 * strength, 'triangle');
  };

  const showCaption = (text: string, big = false) => {
    if (text !== captionText) {
      captionText = text;
      if (text) caption.textContent = text;
      caption.classList.toggle('big', big);
      caption.classList.toggle('on', text !== '');
    }
    if (!text) return;
    const [left, top] = stage.toScreen(x, y - (stage.small ? 4.7 : 4.5) * scale);
    caption.style.left = `${left}px`;
    caption.style.top = `${top}px`;
  };

  const perform = (now: number, dt: number, warmth: number) => {
    pen.clear();
    pulse *= Math.exp(-dt * 4.5);
    let shown: { text: string; big?: boolean } = { text: '' };

    if (active !== NONE) {
      const act = ACTS[active];
      if (calm) actTime = act.still;
      else {
        previousActTime = actTime;
        actTime += dt;
        if (actTime >= act.length) {
          actTime -= act.length;
          previousActTime = -9;
        }
      }
      if (actTime >= 0) {
        act.draw(actTime, pen, beat);
        const current = act.captions.filter((c) => actTime >= c.from).at(-1)!;
        const text = typeof current.text === 'string' ? current.text : current.text(actTime);
        shown = { text, big: current.big };
      }
    } else if (!calm && assembled > 0.9 && charge < 0.05) {
      const strength = heartbeat(now / 1000, pen, warmth > 0.5 ? 'gold' : 'blue');
      pulse = Math.max(pulse, strength * 0.42);
    }

    pen.flush();
    pen.group.position.set(x, y, 0.9 * scale);
    pen.group.scale.setScalar(scale);
    pen.group.rotation.set(turnX * 0.45, turnY * 0.45 * (1 - open), 0);
    showCaption(shown.text, shown.big);
  };

  /** A thin line from the heading to its layer, while the core is open. */
  const corner = new THREE.Vector3();
  const unspin = new THREE.Matrix4();
  const drawCallout = () => {
    if (stage.small || active === NONE || open <= 0.6 || focus[active] <= 0.5) {
      callout.style.opacity = '0';
      return;
    }
    const { group } = layers[active];
    const radius = CALLOUT_RADIUS[active] * 0.72;
    corner
      .set(-radius, radius, 0)
      .applyMatrix4(unspin.makeRotationZ(-group.rotation.z))
      .applyMatrix4(group.matrixWorld)
      .project(stage.camera);
    const endX = ((corner.x + 1) * stage.width) / 2;
    const endY = ((1 - corner.y) * stage.height) / 2;
    const heading = sections[active].querySelector('h2')!.getBoundingClientRect();
    const startY = Math.max(28, heading.top - 16);
    calloutLine.setAttribute(
      'd',
      `M${heading.left} ${startY}H${Math.max(heading.left + 80, endX - 60)}L${endX - 7} ${endY - (endY > startY ? 7 : -7)}`,
    );
    const drawn = (focus[active] - 0.5) * 2;
    const length = calloutLine.getTotalLength();
    calloutLine.style.strokeDasharray = String(length);
    calloutLine.style.strokeDashoffset = String(length * (1 - Math.min(1, drawn * 1.08)));
    calloutDot.setAttribute('cx', String(endX));
    calloutDot.setAttribute('cy', String(endY));
    callout.style.opacity = String(Math.min(1, drawn * 2));
  };

  const moveReticle = (dt: number) => {
    if (!reticleAt.used || calm) return;
    const k = 1 - Math.exp(-dt * 16);
    reticleAt.x = lerp(reticleAt.x, reticleAt.toX, k);
    reticleAt.y = lerp(reticleAt.y, reticleAt.toY, k);
    reticle.style.transform = `translate(${reticleAt.x}px,${reticleAt.y}px)`;
    reticle.style.opacity = scrollY < career.offsetTop - stage.height * 0.5 ? '1' : '0';
    reticle.classList.toggle('on', hovered !== NONE || holding);
    const label = !holding && hovered !== NONE ? links[hovered].textContent! : '';
    if (reticleLabel.textContent !== label) reticleLabel.textContent = label;
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    const k = calm ? 1 : 1 - Math.exp(-dt * 5);

    findActiveSection();
    if (active !== NONE && (calm || open > 0.45)) build(active);
    if (!calm) stage.tuneQuality(now, dt);
    const careerTop = career.getBoundingClientRect().top;
    const contactTop = contact.getBoundingClientRect().top;
    if (contactTop < stage.height * 0.7) buildAll();

    // The career and skills bands cover the whole window, so there is nothing to draw behind them.
    if (careerTop <= 0 && contactTop >= stage.height) {
      callout.style.opacity = '0';
      showCaption('');
    } else {
      charge = holding ? Math.min(1, charge + dt * 0.75) : charge * Math.exp(-dt * 7);
      sound.charge(charge);
      meter.style.transform = `scaleX(${holding ? charge : 0})`;
      boost *= Math.exp(-dt * 1.6);

      assembleParts(dt);
      placeCore(k, contactTop < stage.height);
      layers.forEach((layer, i) => updateLayer(layer, i, now, dt, k));
      const warmth = layers.reduce((sum, l) => sum + l.built, 0) / layers.length;
      backdrop.update({
        now,
        dt,
        core,
        scale,
        x,
        y,
        warmth,
        charge,
        opacity: 0.62 * assembled * (1 - open * 0.75) * (active === NONE ? 1 : 0.3),
        pointer: {
          x: pointer.x * 2 * VIEW_HALF_HEIGHT * stage.camera.aspect,
          y: -pointer.y * 2 * VIEW_HALF_HEIGHT,
        },
      });
      perform(now, dt, warmth);

      if (!calm && assembled >= 1) sphere.rotation.set(now / 1400, now / 1100, 0);
      const waveAge = (now - waveStart) / 900;
      wave.visible = waveAge < 1 && !calm;
      wave.scale.setScalar(0.5 + Math.max(0, waveAge) * 7);
      waveMaterial.opacity = 0.9 * (1 - smooth(waveAge, 0, 1));

      stage.render();
      drawCallout();
    }
    moveReticle(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
