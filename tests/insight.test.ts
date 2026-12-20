import { describe, expect, it } from 'vitest';
import {
  GameSession,
  Xoshiro128ss,
  anticipationReels,
  emptyTruthLog,
  isLossDisguisedAsWin,
  isNearMiss,
  isNetWin,
  parseTruthLog,
  playRound,
  recordRound,
  type RoundResult,
} from '../engine/index.ts';
import { GAME } from './helpers.ts';

/** Juega rondas con semilla fija hasta encontrar una que cumpla `pred`. */
function findRound(pred: (r: RoundResult) => boolean, seed = 1, max = 200_000): RoundResult {
  const rng = new Xoshiro128ss(seed);
  for (let i = 0; i < max; i++) {
    const r = playRound(GAME, rng, { bet: 1000, mode: 'spin', boost: false });
    if (pred(r)) return r;
  }
  throw new Error('no encontrada');
}

describe('pérdidas disfrazadas de victoria y ganancia neta', () => {
  it('LDW: 0 < premio ≤ coste; ganancia neta: premio > coste', () => {
    expect(isLossDisguisedAsWin({ totalWin: 400, stake: 1000 })).toBe(true);
    expect(isLossDisguisedAsWin({ totalWin: 1000, stake: 1000 })).toBe(true);
    expect(isLossDisguisedAsWin({ totalWin: 0, stake: 1000 })).toBe(false);
    expect(isLossDisguisedAsWin({ totalWin: 1001, stake: 1000 })).toBe(false);
    expect(isNetWin({ totalWin: 1001, stake: 1000 })).toBe(true);
    expect(isNetWin({ totalWin: 1000, stake: 1000 })).toBe(false);
  });

  it('una ronda real con premio pequeño se clasifica como LDW', () => {
    const r = findRound((x) => x.totalWin > 0 && x.totalWin < x.stake);
    expect(isLossDisguisedAsWin(r)).toBe(true);
    expect(isNetWin(r)).toBe(false);
  });
});

describe('casi-premios y anticipación', () => {
  it('anticipationReels: los rodillos que quedan tras ver need−1 dispersores', () => {
    expect(anticipationReels([], 5, 3)).toEqual([]);
    expect(anticipationReels([{ reel: 0 }], 5, 3)).toEqual([]);
    expect(anticipationReels([{ reel: 0 }, { reel: 2 }], 5, 3)).toEqual([3, 4]);
    expect(anticipationReels([{ reel: 1 }, { reel: 1 }], 5, 3)).toEqual([2, 3, 4]);
    // El segundo dispersor en el último rodillo: no queda nada por anticipar.
    expect(anticipationReels([{ reel: 0 }, { reel: 4 }], 5, 3)).toEqual([]);
    expect(anticipationReels([{ reel: 9 }, { reel: -1 }], 5, 3)).toEqual([]);
    expect(anticipationReels([{ reel: 0 }], 5, 1)).toEqual([]);
  });

  it('una ronda con exactamente 2 balizas y sin bonus es casi-premio', () => {
    const r = findRound((x) => !x.bonus && x.base?.scatters.length === 2, 7);
    expect(isNearMiss(GAME, r)).toBe(true);
  });

  it('una ronda con bonus nunca es casi-premio', () => {
    const r = findRound((x) => x.bonus !== null, 3);
    expect(isNearMiss(GAME, r)).toBe(false);
  });

  it('una ronda con 0 balizas no es casi-premio', () => {
    const r = findRound(
      (x) => !x.bonus && x.base?.scatters.length === 0 && x.respins.length === 0,
      5,
    );
    expect(isNearMiss(GAME, r)).toBe(false);
  });
});

describe('registro de la verdad', () => {
  it('suma rondas, LDW, compras, turbo y autoplay de forma coherente', () => {
    const log = emptyTruthLog();
    const rng = new Xoshiro128ss(99);
    let staked = 0;
    let won = 0;
    for (let i = 0; i < 2000; i++) {
      const r = playRound(GAME, rng, { bet: 1000, mode: 'spin', boost: false });
      staked += r.stake;
      won += r.totalWin;
      recordRound(log, GAME, r, { turbo: i % 2 === 0, autoplay: i % 4 === 0 });
    }
    const buy = playRound(GAME, rng, { bet: 1000, mode: 'buyFS', boost: false });
    recordRound(log, GAME, buy, { turbo: false, autoplay: false });
    expect(log.rounds).toBe(2001);
    expect(log.staked).toBe(staked + buy.stake);
    expect(log.won).toBe(won + buy.totalWin);
    expect(log.turboRounds).toBe(1000);
    expect(log.autoplayRounds).toBe(500);
    expect(log.bonusBuys).toBe(1);
    expect(log.bonusBuyCost).toBe(buy.stake);
    expect(log.ldw).toBeGreaterThan(0);
    expect(log.ldw + log.netWins).toBe(log.hits);
    expect(log.ldwReturned).toBeLessThanOrEqual(log.ldwStaked);
    expect(log.nearMiss).toBeGreaterThan(0);
    expect(log.anticipations).toBeGreaterThan(0);
    expect(parseTruthLog(JSON.parse(JSON.stringify(log)))).toEqual(log);
  });

  it('parseTruthLog rechaza datos corruptos', () => {
    expect(parseTruthLog(null)).toBeNull();
    expect(parseTruthLog('x')).toBeNull();
    expect(parseTruthLog({ ...emptyTruthLog(), rounds: -1 })).toBeNull();
    expect(parseTruthLog({ ...emptyTruthLog(), staked: Number.NaN })).toBeNull();
    expect(parseTruthLog({ ...emptyTruthLog(), hits: 3, rounds: 1 })).toBeNull();
    const partial: Partial<ReturnType<typeof emptyTruthLog>> = { ...emptyTruthLog() };
    delete partial.ldw;
    expect(parseTruthLog(partial)).toBeNull();
  });
});

describe('sesión tras recargar', () => {
  it('restore reproduce saldo y estadísticas exactos', () => {
    const s = new GameSession(GAME, new Xoshiro128ss(4), 100_000);
    for (let i = 0; i < 300; i++) s.play({ bet: 100, mode: 'spin', boost: false });
    s.topUp(10_000);
    const snap = JSON.parse(JSON.stringify(s.snapshot())) as unknown;
    const r = GameSession.restore(GAME, new Xoshiro128ss(5), snap);
    expect(r.snapshot()).toEqual(s.snapshot());
    // Sigue jugando con normalidad y mantiene la invariante.
    r.play({ bet: 100, mode: 'spin', boost: false });
    const after = r.snapshot();
    expect(after.balance).toBe(
      after.initialBalance + after.topUps - after.stats.totalStaked + after.stats.totalWon,
    );
  });

  it('restore rechaza saldos manipulados o datos corruptos', () => {
    const s = new GameSession(GAME, new Xoshiro128ss(4), 10_000);
    s.play({ bet: 100, mode: 'spin', boost: false });
    const snap = s.snapshot();
    const rng = new Xoshiro128ss(1);
    expect(() => GameSession.restore(GAME, rng, { ...snap, balance: snap.balance + 1 })).toThrow(
      RangeError,
    );
    expect(() => GameSession.restore(GAME, rng, { ...snap, topUps: -5 })).toThrow(RangeError);
    expect(() => GameSession.restore(GAME, rng, null)).toThrow(RangeError);
    expect(() =>
      GameSession.restore(GAME, rng, { ...snap, stats: { ...snap.stats, wins: 99 } }),
    ).toThrow(RangeError);
  });
});

describe('verificación del simulador', () => {
  it('verify() aprueba un resumen de diseño y rechaza desviaciones', async () => {
    const { verify } = await import('../scripts/sim.ts');
    const base = {
      rtp: 0.9627,
      rtpStdErr: 0.006,
      fsFrequency: 1 / 180,
      sfsFrequency: 1 / 1543,
    };
    const ok = verify(base as Parameters<typeof verify>[0]);
    expect(ok.ok).toBe(true);
    expect(ok.checks).toHaveLength(3);
    expect(verify({ ...base, rtp: 0.93 } as Parameters<typeof verify>[0]).ok).toBe(false);
    expect(verify({ ...base, fsFrequency: 1 / 150 } as Parameters<typeof verify>[0]).ok).toBe(
      false,
    );
    expect(verify({ ...base, sfsFrequency: 1 / 1000 } as Parameters<typeof verify>[0]).ok).toBe(
      false,
    );
  });
});
