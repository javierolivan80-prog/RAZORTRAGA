/**
 * Tests estadísticos.
 *
 * Tolerancia declarada (docs/CALIBRATION.md): el RTP teórico de cada modo está a ≤ 0,5 puntos de 96,27 %.
 * Con una muestra finita se acepta |RTP_medido − 96,27 %| ≤ 0,5 pp + 3,29·EE (99,9 % bilateral),
 * donde EE es el error estándar medido en la propia muestra.
 */
import { describe, expect, it } from 'vitest';
import {
  Xoshiro128ss,
  addRound,
  emptyStats,
  playRound,
  summarize,
  type RoundMode,
} from '../engine/index.ts';
import { GAME } from './helpers.ts';

const TARGET = 0.9627;
const TOL = 0.005;

function measure(mode: RoundMode, boost: boolean, n: number, seed: number) {
  const rng = new Xoshiro128ss(seed);
  const s = emptyStats();
  for (let i = 0; i < n; i++) addRound(s, playRound(GAME, rng, { bet: 100, mode, boost }));
  return summarize(s);
}

describe('estadística', () => {
  it.each([
    ['base', 'spin', false, 1_500_000, 1001],
    ['boost', 'spin', true, 1_000_000, 1002],
    ['compra FS', 'buyFS', false, 60_000, 1003],
    ['compra SFS', 'buySFS', false, 40_000, 1004],
  ] as const)('RTP %s dentro de tolerancia', (_, mode, boost, n, seed) => {
    const sum = measure(mode, boost, n, seed);
    const bound = TOL + 3.29 * sum.rtpStdErr;
    expect(Math.abs(sum.rtp - TARGET)).toBeLessThanOrEqual(bound);
    // La prueba debe tener potencia: el EE no puede ser enorme.
    expect(sum.rtpStdErr).toBeLessThan(0.03);
  });

  it('hit frequency, frecuencia de bonus y volatilidad en rango de diseño', () => {
    const sum = measure('spin', false, 1_000_000, 1005);
    expect(sum.hitFrequency).toBeGreaterThan(0.24);
    expect(sum.hitFrequency).toBeLessThan(0.27);
    expect(1 / sum.fsFrequency).toBeGreaterThan(150);
    expect(1 / sum.fsFrequency).toBeLessThan(200);
    expect(1 / sum.sfsFrequency).toBeGreaterThan(1200);
    expect(1 / sum.sfsFrequency).toBeLessThan(1900);
    // Volatilidad muy alta (C3): σ por ronda claramente por encima de una slot de volatilidad media (~5).
    expect(sum.stdDev).toBeGreaterThan(10);
  });
});
