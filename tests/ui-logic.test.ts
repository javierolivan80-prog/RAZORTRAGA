import { describe, expect, it } from 'vitest';
import {
  afterAutoplayRound,
  formatCredits,
  startAutoplay,
  stepBet,
  stopAutoplay,
  winTier,
  type AutoplaySettings,
} from '../ui/logic.ts';

describe('formato de créditos', () => {
  it.each([
    [0, '0,00'],
    [10, '0,01'],
    [100, '0,10'],
    [1000, '1,00'],
    [1_000_000, '1.000,00'],
    [123_456_780, '123.456,78'],
    [-2500, '−2,50'],
  ])('%i mc → %s', (mc, txt) => {
    expect(formatCredits(mc)).toBe(txt);
  });
});

describe('apuesta', () => {
  const levels = [100, 200, 500];
  it('no sale de los límites', () => {
    expect(stepBet(levels, 0, -1)).toBe(0);
    expect(stepBet(levels, 0, 1)).toBe(1);
    expect(stepBet(levels, 2, 1)).toBe(2);
  });
});

describe('autoplay', () => {
  const base: AutoplaySettings = {
    spins: 3,
    stopOnAnyWin: false,
    stopOnBonus: false,
    stopBelowBalance: 0,
  };
  const round = { win: 0, bonus: false, balance: 10_000, nextStake: 1000 };

  it('cuenta los giros y termina', () => {
    let st = startAutoplay(base);
    st = afterAutoplayRound(st, base, round);
    expect(st).toEqual({ remaining: 2, running: true, stopReason: null });
    st = afterAutoplayRound(st, base, round);
    st = afterAutoplayRound(st, base, round);
    expect(st).toEqual({ remaining: 0, running: false, stopReason: 'Giros completados' });
  });

  it('para al ganar, en bonus, bajo el límite y sin saldo', () => {
    const st = startAutoplay(base);
    expect(
      afterAutoplayRound(st, { ...base, stopOnAnyWin: true }, { ...round, win: 1 }).stopReason,
    ).toBe('Premio conseguido');
    expect(afterAutoplayRound(st, { ...base, stopOnAnyWin: true }, round).running).toBe(true);
    expect(
      afterAutoplayRound(st, { ...base, stopOnBonus: true }, { ...round, bonus: true }).stopReason,
    ).toBe('Bonus conseguido');
    expect(afterAutoplayRound(st, { ...base, stopBelowBalance: 20_000 }, round).stopReason).toBe(
      'Saldo por debajo del límite',
    );
    expect(afterAutoplayRound(st, base, { ...round, balance: 500 }).stopReason).toBe(
      'Saldo insuficiente',
    );
  });

  it('detener y validar', () => {
    expect(stopAutoplay(startAutoplay(base)).running).toBe(false);
    expect(() => startAutoplay({ ...base, spins: 0 })).toThrow(RangeError);
  });

  it('niveles de celebración', () => {
    expect(winTier(0)).toBe('none');
    expect(winTier(5)).toBe('win');
    expect(winTier(20)).toBe('big');
    expect(winTier(100)).toBe('mega');
    expect(winTier(10000)).toBe('max');
  });
});
