import { describe, expect, it } from 'vitest';
import {
  afterAutoplayRound,
  celebrationTier,
  countUpMs,
  formatDuration,
  reminderDue,
  resultMessage,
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
    expect(st).toEqual({ remaining: 2, running: true, stopReason: null, net: 0 });
    st = afterAutoplayRound(st, base, round);
    st = afterAutoplayRound(st, base, round);
    expect(st).toEqual({ remaining: 0, running: false, stopReason: 'Giros completados', net: 0 });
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

describe('celebración honesta (win > coste)', () => {
  it('no celebra premios iguales o inferiores a lo apostado', () => {
    expect(celebrationTier(0, 1000, false)).toBe('none');
    expect(celebrationTier(10, 1000, false)).toBe('none');
    expect(celebrationTier(900, 1000, false)).toBe('none');
    expect(celebrationTier(1000, 1000, false)).toBe('none');
    expect(celebrationTier(0, 0, false)).toBe('none');
  });

  it('niveles por múltiplo del coste', () => {
    expect(celebrationTier(1001, 1000, false)).toBe('win');
    expect(celebrationTier(4999, 1000, false)).toBe('win');
    expect(celebrationTier(5000, 1000, false)).toBe('nice');
    expect(celebrationTier(20_000, 1000, false)).toBe('big');
    expect(celebrationTier(100_000, 1000, false)).toBe('mega');
    expect(celebrationTier(1_000_000, 1000, false)).toBe('max');
    expect(celebrationTier(1, 1000, true)).toBe('max');
  });

  it('una compra de bonus con premio < coste no se celebra aunque supere la apuesta base', () => {
    // coste 100x la apuesta de 1 crédito; premio 96x → pérdida neta
    expect(celebrationTier(96_000, 100_000, false)).toBe('none');
  });

  it('el conteo es más largo cuanto mayor el premio', () => {
    const order = (['none', 'win', 'nice', 'big', 'mega', 'max'] as const).map(countUpMs);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBe(0);
  });

  it('el mensaje siempre dice el resultado neto', () => {
    expect(resultMessage(0, 1000)).toBe('Sin premio esta vez.');
    expect(resultMessage(400, 1000)).toBe('Recuperas 0,40 de 1,00 apostados (pérdida neta 0,60).');
    expect(resultMessage(1000, 1000)).toBe('Recuperas exactamente lo apostado.');
    expect(resultMessage(5000, 1000)).toBe('Premio: 5,00 (ganancia neta 4,00).');
  });
});

describe('recordatorio de sesión', () => {
  it('aparece cada 15 min por defecto y no se repite', () => {
    const half = 15 * 60 * 1000;
    expect(reminderDue(half - 1, 0)).toBe(false);
    expect(reminderDue(half, 0)).toBe(true);
    expect(reminderDue(half, 1)).toBe(false);
    expect(reminderDue(2 * half, 1)).toBe(true);
  });
  it('formato de duración', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65_000)).toBe('01:05');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
  });
});

describe('autoplay: límites de pérdida y de premio único', () => {
  const base = { spins: 50, stopOnAnyWin: false, stopOnBonus: false, stopBelowBalance: 0 };
  it('para cuando la pérdida neta de la serie alcanza el límite', () => {
    const s = { ...base, lossLimit: 3000 };
    let st = startAutoplay(s);
    const round = { win: 0, bonus: false, balance: 1e9, nextStake: 1000, stake: 1000 };
    st = afterAutoplayRound(st, s, round);
    st = afterAutoplayRound(st, s, round);
    expect(st.running).toBe(true);
    expect(st.net).toBe(-2000);
    st = afterAutoplayRound(st, s, round);
    expect(st.running).toBe(false);
    expect(st.stopReason).toBe('Límite de pérdida alcanzado');
  });
  it('los premios compensan la pérdida neta', () => {
    const s = { ...base, lossLimit: 3000 };
    let st = startAutoplay(s);
    st = afterAutoplayRound(st, s, {
      win: 0,
      bonus: false,
      balance: 1e9,
      nextStake: 1000,
      stake: 1000,
    });
    st = afterAutoplayRound(st, s, {
      win: 5000,
      bonus: false,
      balance: 1e9,
      nextStake: 1000,
      stake: 1000,
    });
    expect(st.net).toBe(3000);
    expect(st.running).toBe(true);
  });
  it('para con un premio único igual o mayor que el límite', () => {
    const s = { ...base, singleWinLimit: 10_000 };
    let st = startAutoplay(s);
    st = afterAutoplayRound(st, s, {
      win: 9_990,
      bonus: false,
      balance: 1e9,
      nextStake: 1000,
      stake: 1000,
    });
    expect(st.running).toBe(true);
    st = afterAutoplayRound(st, s, {
      win: 10_000,
      bonus: false,
      balance: 1e9,
      nextStake: 1000,
      stake: 1000,
    });
    expect(st.stopReason).toBe('Límite de premio único alcanzado');
  });
});
