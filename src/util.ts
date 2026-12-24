export const TAU = Math.PI * 2;

/** The visitor asked for less motion, so everything is shown as a still. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** 0 before `from`, 1 after `to`, and a smooth curve between them. */
export const smooth = (t: number, from: number, to: number) => {
  const u = clamp01((t - from) / (to - from));
  return u * u * (3 - 2 * u);
};

/** Fades in between a and b, then out between c and d. */
export const fade = (t: number, a: number, b: number, c: number, d: number) =>
  smooth(t, a, b) * (1 - smooth(t, c, d));

export type Point = [number, number];
export const polar = (angle: number, radius: number): Point => [
  Math.cos(angle) * radius,
  Math.sin(angle) * radius,
];
