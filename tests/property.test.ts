import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { GAME_CONFIG } from '../config/game.ts';
import {
  GameSession,
  InsufficientFundsError,
  Xoshiro128ss,
  playRound,
  type RoundMode,
  type StageResult,
} from '../engine/index.ts';
import { GAME } from './helpers.ts';

const levels = GAME_CONFIG.bet.levels;
const arbReq = fc.record({
  bet: fc.constantFrom(...levels),
  mode: fc.constantFrom<RoundMode>('spin', 'spin', 'spin', 'buyFS', 'buySFS'),
  boost: fc.boolean(),
});

function stageNumbers(s: StageResult): number[] {
  return [
    s.winCx,
    s.multiplier,
    ...s.lineWins.map((w) => w.payCx),
    ...s.instantWins.map((w) => w.prizeCx),
    ...s.multis.map((m) => m.value),
    s.coinMultiplier,
    s.collectedCx,
  ];
}

describe('propiedades', () => {
  it('el pago nunca es negativo, siempre es entero y nunca NaN; la ronda es serializable', () => {
    void fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 }), arbReq, (seed, req0) => {
        const req = { ...req0, boost: req0.mode === 'spin' && req0.boost };
        const r = playRound(GAME, new Xoshiro128ss(seed), req);
        const nums = [
          r.stake,
          r.totalWin,
          r.totalWinCx,
          ...(r.base ? stageNumbers(r.base) : []),
          ...r.respins.flatMap(stageNumbers),
          ...(r.bonus?.spins.flatMap(stageNumbers) ?? []),
        ];
        for (const n of nums) {
          expect(Number.isFinite(n)).toBe(true);
          expect(Number.isInteger(n)).toBe(true);
          expect(n).toBeGreaterThanOrEqual(0);
        }
        expect(r.totalWin).toBe((r.totalWinCx * req.bet) / 100);
        expect(r.totalWinCx).toBeLessThanOrEqual(GAME_CONFIG.maxWinX * 100);
        expect(JSON.parse(JSON.stringify(r))).toEqual(r);
      }),
      { numRuns: 400 },
    );
  });

  it('créditos conservados: saldo = inicial − Σ costes + Σ premios', () => {
    void fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 2 ** 31 }),
        fc.array(arbReq, { minLength: 1, maxLength: 60 }),
        (seed, reqs) => {
          const s = new GameSession(GAME, new Xoshiro128ss(seed), 50_000_000);
          let staked = 0;
          let won = 0;
          for (const req0 of reqs) {
            const req = { ...req0, boost: req0.mode === 'spin' && req0.boost };
            const before = s.balance;
            if (!s.canAfford(req)) {
              expect(() => s.play(req)).toThrow(InsufficientFundsError);
              expect(s.balance).toBe(before);
              continue;
            }
            const r = s.play(req);
            staked += r.stake;
            won += r.totalWin;
            expect(s.balance).toBe(before - r.stake + r.totalWin);
          }
          expect(s.balance).toBe(50_000_000 - staked + won);
          const snap = s.snapshot();
          expect(snap.stats.totalStaked).toBe(staked);
          expect(snap.stats.totalWon).toBe(won);
          expect(Number.isInteger(s.balance)).toBe(true);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('saldo insuficiente: no cobra, no gira y no cambia el estado', () => {
    const s = new GameSession(GAME, new Xoshiro128ss(1), 50);
    expect(s.canAfford({ bet: 100, mode: 'spin', boost: false })).toBe(false);
    expect(() => s.play({ bet: 100, mode: 'spin', boost: false })).toThrow(InsufficientFundsError);
    expect(s.balance).toBe(50);
    expect(s.snapshot().stats.rounds).toBe(0);
  });

  it('recargas: saldo = inicial + recargas − Σ costes + Σ premios', () => {
    const s = new GameSession(GAME, new Xoshiro128ss(4));
    expect(s.balance).toBe(10_000);
    let staked = 0;
    let won = 0;
    for (let i = 0; i < 30; i++) {
      const req = { bet: 1000, mode: 'spin' as const, boost: false };
      if (!s.canAfford(req)) s.topUp();
      const r = s.play(req);
      staked += r.stake;
      won += r.totalWin;
    }
    const snap = s.snapshot();
    expect(snap.topUps % GAME_CONFIG.bet.topUpAmount).toBe(0);
    expect(s.balance).toBe(10_000 + snap.topUps - staked + won);
    expect(() => {
      s.topUp(0);
    }).toThrow(RangeError);
    s.reset();
    expect(s.snapshot().topUps).toBe(0);
  });

  it('reinicio de créditos vuelve al saldo inicial y borra estadísticas', () => {
    const s = new GameSession(GAME, new Xoshiro128ss(1));
    const req = { bet: 100, mode: 'spin', boost: false } as const;
    for (let i = 0; i < 20 && s.canAfford(req); i++) s.play(req);
    expect(s.snapshot().stats.rounds).toBeGreaterThan(0);
    s.reset();
    expect(s.balance).toBe(GAME_CONFIG.bet.startingBalance);
    expect(s.snapshot().stats.rounds).toBe(0);
  });
});
