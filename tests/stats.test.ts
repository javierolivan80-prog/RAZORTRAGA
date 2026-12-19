import { describe, expect, it } from 'vitest';
import {
  Xoshiro128ss,
  addRound,
  bucketIndex,
  emptyStats,
  mergeStats,
  playRound,
  summarize,
} from '../engine/index.ts';
import { GAME, withConfig } from './helpers.ts';

describe('acumulador de estadísticas', () => {
  it('el desglose suma exactamente el RTP total, también con tope', () => {
    for (const game of [GAME, withConfig({ maxWinX: 5 })]) {
      for (const mode of ['spin', 'buyFS', 'buySFS'] as const) {
        const rng = new Xoshiro128ss(5);
        const s = emptyStats();
        for (let i = 0; i < (mode === 'spin' ? 20_000 : 500); i++)
          addRound(s, playRound(game, rng, { bet: 100, mode, boost: false }));
        const sum = summarize(s);
        expect(sum.rtpBaseLines + sum.rtpBaseInstant + sum.rtpFS + sum.rtpSFS).toBeCloseTo(
          sum.rtp,
          12,
        );
        expect(sum.distribution.reduce((a, d) => a + d.rtpShare, 0)).toBeCloseTo(sum.rtp, 12);
        expect(sum.distribution.reduce((a, d) => a + d.rounds, 0)).toBe(sum.rounds);
      }
    }
  });

  it('mergeStats equivale a acumular todo junto', () => {
    const rng = new Xoshiro128ss(9);
    const all = emptyStats();
    const a = emptyStats();
    const b = emptyStats();
    for (let i = 0; i < 4000; i++) {
      const r = playRound(GAME, rng, { bet: 100, mode: 'spin', boost: false });
      addRound(all, r);
      addRound(i < 2000 ? a : b, r);
    }
    const m = mergeStats(a, b);
    expect(summarize(m).rtp).toBeCloseTo(summarize(all).rtp, 12);
    expect(m.buckets).toEqual(all.buckets);
    expect(m.maxWinX).toBe(all.maxWinX);
  });

  it('tramos de distribución', () => {
    expect(bucketIndex(0)).toBe(0);
    expect(bucketIndex(0.1)).toBe(1);
    expect(bucketIndex(1)).toBe(2);
    expect(bucketIndex(9999)).toBe(13);
    expect(bucketIndex(10000)).toBe(14);
  });
});
