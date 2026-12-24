import { TAU, fade, polar, smooth, type Point } from '../util';
import { curve, type Ink, type Pen } from './ink';

/** Makes the core pulse, with a note, when the act passes a moment. */
export type Beat = (at: number, strength: number, pitch: number) => void;

export interface Caption {
  from: number;
  text: string | ((t: number) => string);
  big?: boolean;
}

/** A short loop in which the core shows one area of work. `t` is in seconds. */
export interface Act {
  length: number;
  /** The moment shown when the visitor asked for less motion. */
  still: number;
  captions: Caption[];
  draw(t: number, pen: Pen, beat: Beat): void;
}

const CORE: Point = [0, 0];
/** 1 at the moment `at`, then fading. 0 before it. */
const flash = (t: number, at: number, speed: number) => (t > at ? Math.exp(-(t - at) * speed) : 0);

/** Students travel round through three gates and into the core. */
const education: Act = {
  length: 7.5,
  still: 3.6,
  captions: [
    { from: 0, text: 'A student applies' },
    { from: 2.2, text: 'A loan partner is found' },
    { from: 4, text: 'The money reaches the university' },
  ],
  draw(t, pen, beat) {
    const radius = 4.05;
    const start = 2.95;
    const sweep = 3.1;
    const travel = 3.9;
    const gates = [2.5, 1.35, 0.2];
    const departures = [0, 1.15, 2.3, 3.45];

    pen.arc(radius, start, -0.35, 0.014, 'blue', 0.4);
    departures.forEach((leaves, n) => {
      const u = (t - leaves) / travel;
      if (u < 1) pen.comet((q) => polar(start - q * sweep, radius), u, 0.1, 'gold', 1, 0.11);
      const inward = curve(polar(-0.15, radius), polar(-0.35, 2.4), CORE);
      pen.comet(inward, (t - leaves - 3.45) / 0.75, 0.11, 'gold', 1.1, 0.5);
      beat(leaves + 4.15, 0.75, 330 + n * 50);
    });

    gates.forEach((angle, i) => {
      const passes = departures.map((leaves) => leaves + ((start - angle) / sweep) * travel);
      const lit = Math.max(...passes.map((at) => flash(t, at, 2.4)));
      const centre = polar(angle, radius);
      const ink: Ink = lit > 0.15 ? 'gold' : 'blue';
      pen.circle(0.34, 0.03, ink, 0.55 + lit * 1.5, centre);
      pen.circle(0.34 + lit * 0.2, 0.012, 'gold', lit, centre);
      for (let k = 0; k <= i; k++)
        pen.dot([centre[0] + (k - i / 2) * 0.17, centre[1]], 0.035, lit > 0.15 ? 'white' : 'blue', 0.8 + lit);
    });
  },
};

/** The same payment arrives twice. A shield stops the second one. */
const fintech: Act = {
  length: 8.5,
  still: 5.05,
  captions: [
    { from: 0, text: 'A payment comes in' },
    { from: 1.4, text: 'Paid' },
    { from: 3.6, text: 'The same payment again' },
    { from: 4.65, text: 'Stopped. Nobody pays twice.' },
  ],
  draw(t, pen, beat) {
    const angle = 0.42;
    const radius = 3.95;
    const source: Point = [6.6, 3.3];
    const shieldHit = polar(angle, radius);

    pen.comet(curve(source, [4.4, 2.6], CORE), t - 0.35, 0.15, 'gold', 1.2, 0.35);
    beat(1.35, 1, 300);
    pen.ripple(t - 1.35, CORE, 'gold', 3.6, 1.1);

    const raised = smooth(t, 1.7, 2.6);
    const hit = flash(t, 4.6, 1.6);
    const lowered = smooth(t, 7.6, 8.4);
    for (let i = 0; i < 28; i++) {
      const a = angle + (i - 13.5) * 0.105;
      const fromMiddle = Math.abs(i - 13.5) / 14;
      const visible = smooth(raised, fromMiddle * 0.6, fromMiddle * 0.6 + 0.4) * (1 - lowered);
      pen.arc(
        radius + hit * 0.12 * Math.cos((a - angle) * 5),
        a - 0.043,
        a + 0.043,
        0.045 + hit * 0.03,
        hit > 0.2 ? 'red' : 'blue',
        visible * (0.55 + hit * 2.2 * Math.exp(-fromMiddle * 2.2)),
      );
    }

    pen.comet(curve(source, [5.4, 2.4], shieldHit), (t - 3.8) / 0.8, 0.15, 'gold', 1.2, 0.35);
    beat(4.6, 0.45, 140);
    pen.spray(t - 4.6, shieldHit, 'red', 34, angle, 2.3, 4.2);
    pen.ripple(t - 4.6, shieldHit, 'red', 1.1, 0.7);

    const settled = fade(t, 5.5, 6, 7.6, 8.3);
    pen.arc(3.62, angle - 1.45, angle - 1.45 + 2.9 * smooth(t, 5.5, 6.5), 0.02, 'gold', settled * 1.2);
  },
};

/** Three clouds of notes, one for each place the assistant searches. Every eighth note is useful. */
const NOTES = Array.from({ length: 42 }, (_, i) => ({
  home: polar([2.35, 0.35, -1.0][i % 3] + (((i * 0.618) % 1) - 0.5) * 1.05, 3.75 + ((i * 0.733) % 1) * 1.15),
  useful: i % 8 === 1,
}));

/** A question wakes the right pieces of knowledge, and one answer goes out. */
const ai: Act = {
  length: 8.5,
  still: 4.5,
  captions: [
    { from: 0, text: 'Someone asks a question' },
    { from: 1.4, text: 'It searches Jira, Bitbucket and Confluence' },
    { from: 4.3, text: 'One clear answer' },
  ],
  draw(t, pen, beat) {
    const shown = 1 - smooth(t, 7.6, 8.4);
    const collected = smooth(t, 2.9, 4.2);

    NOTES.forEach(({ home, useful }, i) => {
      const at: Point = [home[0] + Math.sin(t * 0.8 + i) * 0.07, home[1] + Math.cos(t * 0.7 + i * 2) * 0.07];
      const delay = (i % 9) * 0.09;
      const found = smooth(t, 1.5 + delay, 1.8 + delay) * (useful ? 1 : 1 - smooth(t, 2.4, 2.9));

      for (const j of [i + 3, i + 6]) if (NOTES[j]) pen.line(at, NOTES[j].home, 0.009, 'blue', 0.17 * shown);
      pen.dot(
        at,
        0.05 + 0.03 * found,
        useful && found > 0.5 ? 'gold' : 'blue',
        (0.5 + found * 1.1) * shown * (useful ? 1 - collected * 0.6 : 1),
      );
      if (found > 0.02 && t < 3.1) {
        const reach = smooth(t, 1.35 + delay, 1.7 + delay);
        pen.line(
          CORE,
          [at[0] * reach, at[1] * reach],
          0.014,
          useful ? 'gold' : 'blue',
          (useful ? 0.8 : 0.28) * found * (1 - smooth(t, 2.7, 3.1)),
        );
      }
      if (useful) {
        const bend: Point = [at[0] * 0.5 - at[1] * 0.25, at[1] * 0.5 + at[0] * 0.25];
        pen.comet(curve(at, bend, CORE), t - 2.9 - (i % 5) * 0.12, 0.09, 'gold', 1.1, 0.35);
      }
    });

    pen.comet(curve([-5, -1.2], [-3, -2], CORE), (t - 0.2) / 1.1, 0.11, 'blue', 1.3, 0.3);
    beat(1.3, 0.6, 520);
    beat(4.35, 1, 660);
    pen.ripple(t - 4.35, CORE, 'white', 2.2, 0.8);

    const out = smooth(t, 4.4, 5);
    const beam = out * (1 - smooth(t, 6.9, 7.6));
    const tip: Point = [-0.4 - 4.5 * out, 0];
    pen.line([-0.4, 0], tip, 0.05, 'white', 1.5 * beam);
    pen.line([-0.4, 0], tip, 0.16, 'gold', 0.5 * beam);
    pen.dot(tip, 0.12, 'white', 1.4 * beam);
  },
};

/** 36 slow steps. 34 of them are taken out. */
const STEPS = 36;
const KEPT = 2;
const SLOW_RUN = 3.9;
const performance: Act = {
  length: 9.5,
  still: 6.6,
  captions: [
    {
      from: 0,
      text: (t) => `${Math.max(1, Math.min(STEPS, Math.ceil((t / SLOW_RUN) * STEPS)))} s`,
      big: true,
    },
    { from: 4.3, text: 'Find the repeated work, remove it' },
    { from: 6.2, text: `${KEPT} s`, big: true },
  ],
  draw(t, pen, beat) {
    const done = Math.min(STEPS, (t / SLOW_RUN) * STEPS);
    const removed = smooth(t, 4.4, 5.4);
    const top = Math.PI / 2;

    for (let i = 0; i < STEPS; i++) {
      const angle = top - ((i + 0.5) / STEPS) * TAU;
      const visible = 1 - smooth(t, 8.7, 9.4);
      if (i < KEPT && t > 4.4) {
        const again = t > 5.7 ? smooth(t, 5.7 + i * 0.28, 5.8 + i * 0.28) : 0;
        pen.line(polar(angle, 3.86), polar(angle, 4.32), 0.062, 'gold', (0.7 + 1.5 * again) * visible);
        continue;
      }
      // Steps that are taken out drift away, turning as they go.
      const drift = i < KEPT ? 0 : removed * (0.8 + ((i * 0.618) % 1) * 1.2);
      const turn = angle + (i < KEPT ? 0 : removed * ((i % 2) * 2 - 1) * 1.4);
      const [x, y] = polar(angle, 4.09 + drift);
      const fall = drift * drift * 0.12;
      const [dx, dy] = polar(turn, 0.23);
      const isOn = i < done;
      const isNewest = isOn && i > done - 3;
      pen.line(
        [x - dx, y - fall - dy],
        [x + dx, y - fall + dy],
        0.062,
        isOn ? 'red' : 'blue',
        (isOn ? 0.95 + (isNewest && t < SLOW_RUN ? 1.4 : 0) : 0.3) * (1 - smooth(t, 4.55, 5.6)) * visible,
      );
    }

    if (t < SLOW_RUN) pen.line(CORE, polar(top - (done / STEPS) * TAU, 3.75), 0.02, 'red', 0.8);
    else if (t > 5.7) {
      const angle = top - (smooth(t, 5.7, 6.25) * KEPT * TAU) / STEPS;
      pen.line(CORE, polar(angle, 3.75), 0.03, 'gold', 1.3 * (1 - smooth(t, 7.8, 8.6)));
    }
    for (let i = 1; i <= STEPS; i++) beat((i / STEPS) * SLOW_RUN, 0.15, 900);
    beat(4.4, 0.7, 180);
    beat(6.2, 1, 560);
    pen.ripple(t - 6.2, CORE, 'gold', 3.7, 0.9);
  },
};

/** The right role gets through the gate, the wrong one does not, and both go on the record. */
const security: Act = {
  length: 9,
  still: 5.2,
  captions: [
    { from: 0, text: 'The right role is let in' },
    { from: 3.3, text: 'The wrong role is kept out' },
    { from: 5.1, text: 'Both go on a record nobody can edit' },
  ],
  draw(t, pen, beat) {
    const radius = 3.95;
    const openness = fade(t, 0.7, 1.1, 2, 2.5);
    const gate = 0.2 + openness * 0.17;

    pen.arc(radius, gate, TAU - gate, 0.03, 'blue', 0.6);
    pen.arc(radius + 0.13, gate, TAU - gate, 0.012, 'blue', 0.35);
    for (const side of [-1, 1])
      pen.dot(polar(side * gate, radius), 0.08, openness > 0.3 ? 'gold' : 'blue', 1.1);
    if (openness < 0.98) {
      const alarmed = t > 4.1 && t < 5.2;
      const strength = (0.8 + 1.6 * flash(t, 4.4, 2.2)) * (1 - openness);
      pen.arc(radius, -gate, gate, 0.03, alarmed ? 'red' : 'blue', strength);
    }

    pen.comet((u) => [6.6 - u * 6.6, 0], (t - 0.4) / 1.7, 0.13, 'gold', 1.2, 0.22);
    beat(2.05, 0.9, 480);
    pen.ripple(t - 2.05, CORE, 'gold', 2.4, 0.9);

    const wall = radius + 0.1;
    pen.comet((u) => [6.8 - u * (6.8 - wall), 0], (t - 3.5) / 0.9, 0.13, 'red', 1.3, 0.3);
    beat(4.4, 0.35, 120);
    pen.spray(t - 4.4, [wall, 0], 'red', 26, 0, 2, 3.8);

    // The record: old entries stay, and both visits are added at the end.
    const entry = (at: number, slot: number, ink: Ink) => {
      const written = smooth(t, at, at + 0.7);
      const angle = 2.62 + slot * 0.13;
      const from = radius + 0.25;
      if (written > 0)
        pen.line(
          polar(angle, from),
          polar(angle, from + 0.36 * written),
          0.05,
          ink,
          1.5 * (1 - smooth(t, 8.2, 8.9)),
        );
    };
    for (let slot = -1; slot < 6; slot++) entry(-1, slot, 'blue');
    entry(2.3, 6, 'gold');
    entry(4.9, 7, 'red');
    pen.comet((u) => polar(0.25 + u * 3.15, radius), (t - 1.9) / 0.6, 0.05, 'gold', 0.8);
    pen.comet((u) => polar(0.25 + u * 3.28, radius), (t - 4.4) / 0.6, 0.05, 'red', 0.8);
  },
};

/** A click on a screen goes through the service to the data, and back again. */
const fullStack: Act = {
  length: 8,
  still: 5.6,
  captions: [
    { from: 0, text: 'A click on the screen' },
    { from: 1.9, text: 'Through the service' },
    { from: 2.9, text: 'To the data' },
    { from: 4.3, text: 'And back again' },
  ],
  draw(t, pen, beat) {
    const visible = smooth(t, 0, 0.5) * (1 - smooth(t, 7.2, 7.9));

    const [left, right, bottom, top] = [-5.28, -3.42, 1.73, 2.97];
    const corners: Point[] = [
      [left, bottom],
      [right, bottom],
      [right, top],
      [left, top],
    ];
    corners.forEach((corner, i) => pen.line(corner, corners[(i + 1) % 4], 0.03, 'blue', visible));
    pen.line([left, top - 0.24], [right, top - 0.24], 0.014, 'blue', visible * 0.7);
    const button: Point = [-4.05, 2.1];
    pen.dot(button, 0.06, 'white', fade(t, 0.5, 0.8, 1.3, 1.7) * 1.3);
    pen.ripple(t - 0.9, button, 'white', 0.5, 0.6);

    const [dataX, dataY]: Point = [4.75, -1.9];
    for (let i = 0; i < 3; i++) {
      const lit = flash(t, 3.1 + i * 0.12, 2);
      const at = (step: number): Point => {
        const a = (step / 20) * TAU;
        return [dataX + Math.cos(a) * 0.62, dataY + (i - 1) * 0.42 + Math.sin(a) * 0.19];
      };
      for (let step = 0; step < 20; step++)
        pen.line(at(step), at(step + 1), 0.026, lit > 0.2 ? 'gold' : 'blue', visible * (0.75 + lit * 1.4));
    }
    for (const side of [-0.62, 0.62])
      pen.line([dataX + side, dataY - 0.42], [dataX + side, dataY + 0.42], 0.02, 'blue', visible * 0.7);

    const toCore = curve([-3.75, 1.95], [-2.2, 2.2], CORE);
    const toData = curve(CORE, [2.6, -0.2], [dataX - 0.6, dataY]);
    pen.comet(toCore, (t - 1.1) / 0.85, 0.11, 'blue', 1.3, 0.3);
    beat(1.95, 0.7, 420);
    pen.comet(toData, (t - 2.1) / 0.9, 0.11, 'blue', 1.3, 0.3);
    beat(3.05, 0.3, 240);
    pen.comet((u) => toData(1 - u), (t - 3.5) / 0.8, 0.12, 'gold', 1.3, 0.3);
    beat(4.3, 0.9, 560);
    pen.comet((u) => toCore(1 - u), (t - 4.4) / 0.8, 0.12, 'gold', 1.3, 0.3);

    [1.45, 1.1, 1.3].forEach((width, i) => {
      const filled = smooth(t, 5.15 + i * 0.13, 5.6 + i * 0.13);
      const y = 2.51 - i * 0.24;
      if (filled > 0)
        pen.line([left + 0.16, y], [left + 0.16 + filled * width, y], 0.045, 'gold', 1.2 * visible);
    });
  },
};

/** In the same order as the sections on the page. */
export const ACTS: Act[] = [education, fintech, ai, performance, security, fullStack];

/** With no section open the core beats like a heart, and sparks run round its rings. Returns the beat, 0 to 1. */
export function heartbeat(t: number, pen: Pen, ink: Ink) {
  const since = t % 1.5;
  pen.circle(0.95 + since * 2.2, 0.02, ink, 0.55 * Math.max(0, 1 - since / 1.05));
  for (let i = 0; i < 6; i++) {
    const direction = i % 2 ? 1 : -1;
    const angle = t * (i % 2 ? 0.9 : -0.7) + (i * TAU) / 6;
    for (let j = 0; j < 9; j++) {
      const k = 1 - j / 9;
      pen.dot(polar(angle - direction * j * 0.035, [2.2, 1.19, 2.7][i % 3]), 0.05 * k, ink, 0.9 * k);
    }
  }
  return Math.exp(-since * 9) + 0.7 * flash(since, 0.24, 9);
}
