/** Funciones de interpolación (easing). Entrada y salida en [0,1] (salvo back/elastic, que sobrepasan). */
export type Ease = (t: number) => number;

const c1 = 1.70158;
const c2 = c1 * 1.525;
const c3 = c1 + 1;
const c4 = (2 * Math.PI) / 3;
const c5 = (2 * Math.PI) / 4.5;

function bounceOut(x: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

export const linear: Ease = (t) => t;
export const smoothstep: Ease = (t) => t * t * (3 - 2 * t);

export const quadIn: Ease = (t) => t * t;
export const quadOut: Ease = (t) => 1 - (1 - t) * (1 - t);
export const quadInOut: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export const cubicIn: Ease = (t) => t * t * t;
export const cubicOut: Ease = (t) => 1 - Math.pow(1 - t, 3);
export const cubicInOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const quartIn: Ease = (t) => t * t * t * t;
export const quartOut: Ease = (t) => 1 - Math.pow(1 - t, 4);
export const quartInOut: Ease = (t) =>
  t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;

export const quintOut: Ease = (t) => 1 - Math.pow(1 - t, 5);

export const sineIn: Ease = (t) => 1 - Math.cos((t * Math.PI) / 2);
export const sineOut: Ease = (t) => Math.sin((t * Math.PI) / 2);
export const sineInOut: Ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

export const expoIn: Ease = (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10));
export const expoOut: Ease = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

export const backIn: Ease = (t) => c3 * t * t * t - c1 * t * t;
export const backOut: Ease = (t) => 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
export const backInOut: Ease = (t) =>
  t < 0.5
    ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
    : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;

export const elasticOut: Ease = (t) =>
  t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
export const elasticInOut: Ease = (t) =>
  t === 0
    ? 0
    : t === 1
      ? 1
      : t < 0.5
        ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * c5)) / 2
        : (Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * c5)) / 2 + 1;

export const bounceOutEase: Ease = bounceOut;
export const bounceIn: Ease = (t) => 1 - bounceOut(1 - t);

export const EASINGS = {
  linear,
  smoothstep,
  quadIn,
  quadOut,
  quadInOut,
  cubicIn,
  cubicOut,
  cubicInOut,
  quartIn,
  quartOut,
  quartInOut,
  quintOut,
  sineIn,
  sineOut,
  sineInOut,
  expoIn,
  expoOut,
  backIn,
  backOut,
  backInOut,
  elasticOut,
  elasticInOut,
  bounceIn,
  bounceOut: bounceOutEase,
} as const satisfies Record<string, Ease>;

export type EaseName = keyof typeof EASINGS;
