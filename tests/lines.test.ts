import { describe, expect, it } from 'vitest';
import { PAYLINES } from '../config/paylines.ts';
import { GAME_CONFIG } from '../config/game.ts';
import { evaluateLines, toFlatGrid } from '../engine/index.ts';
import { GAME, gridOf, onLine } from './helpers.ts';

const evalGrid = (g: string[][]) => evaluateLines(GAME, toFlatGrid(GAME, g));
const pay = (sym: string, n: number): number => GAME_CONFIG.paytable[sym]?.[n] ?? 0;

/** Oráculo independiente: longitud del prefijo común entre dos líneas. */
function prefixLen(a: readonly number[], b: readonly number[]): number {
  let n = 0;
  while (n < a.length && a[n] === b[n]) n++;
  return n;
}

describe('líneas de pago', () => {
  it('hay 50 líneas únicas, de 5 posiciones, filas 0..4', () => {
    expect(PAYLINES).toHaveLength(50);
    expect(new Set(PAYLINES.map((l) => l.join(','))).size).toBe(50);
    for (const l of PAYLINES) {
      expect(l).toHaveLength(5);
      for (const r of l) expect(r >= 0 && r <= 4).toBe(true);
    }
  });

  it.each(PAYLINES.map((l, i) => [i + 1, l] as const))(
    'línea %i paga 5 planetas y solo solapa con las líneas que comparten prefijo',
    (num, line) => {
      const wins = evalGrid(onLine(line, ['planet', 'planet', 'planet', 'planet', 'planet']));
      const own = wins.find((w) => w.line === num - 1);
      expect(own).toEqual({
        line: num - 1,
        symbol: 'planet',
        count: 5,
        positions: line.map((f, r) => [r, f]),
        payCx: pay('planet', 5),
      });
      // Oráculo: cualquier otra línea gana exactamente con su prefijo común (≥3).
      const expected = PAYLINES.map((l, j) => ({ j, n: prefixLen(l, line) }))
        .filter((x) => x.n >= 3)
        .map((x) => ({ line: x.j, count: x.n, payCx: pay('planet', x.n) }));
      expect(wins.map((w) => ({ line: w.line, count: w.count, payCx: w.payCx }))).toEqual(expected);
      for (const w of wins) for (const [r, f] of w.positions) expect(line[r]).toBe(f);
    },
  );
});

describe('tabla de pagos', () => {
  const paying = Object.keys(GAME_CONFIG.paytable);
  const cases = paying.flatMap((s) => [3, 4, 5].map((n) => [s, n] as const));

  it.each(cases)('%s × %i en la línea 1 paga lo configurado', (sym, n) => {
    const syms = Array.from({ length: n }, () => sym);
    const wins = evalGrid(onLine(PAYLINES[0] ?? [], syms));
    expect(wins).toHaveLength(1);
    expect(wins[0]?.symbol).toBe(sym);
    expect(wins[0]?.count).toBe(n);
    expect(wins[0]?.payCx).toBe(pay(sym, n));
  });

  it.each(paying)('%s × 2 no paga', (sym) => {
    expect(evalGrid(onLine(PAYLINES[0] ?? [], [sym, sym]))).toEqual([]);
  });

  it('5 comodines pagan 10x (dato confirmado C6)', () => {
    expect(pay('void', 5)).toBe(1000);
  });

  it('cada símbolo paga más con más coincidencias', () => {
    for (const s of paying) {
      expect(pay(s, 4)).toBeGreaterThan(pay(s, 3));
      expect(pay(s, 5)).toBeGreaterThan(pay(s, 4));
    }
  });

  it('un símbolo que no es de pago rompe la línea', () => {
    for (const breaker of ['comet', 'beacon', 'beaconPrime', 'dust']) {
      const wins = evalGrid(
        onLine(PAYLINES[0] ?? [], ['planet', 'planet', breaker, 'planet', 'planet']),
      );
      expect(wins).toEqual([]);
    }
  });
});

describe('comodines', () => {
  const L = PAYLINES[0] ?? [];
  const one = (syms: string[]) => {
    const wins = evalGrid(onLine(L, syms));
    expect(wins.length).toBeLessThanOrEqual(1);
    return wins[0] ?? null;
  };

  it('sustituye al inicio, en medio y al final', () => {
    expect(one(['void', 'planet', 'planet'])).toMatchObject({ symbol: 'planet', count: 3 });
    expect(one(['planet', 'void', 'planet'])).toMatchObject({ symbol: 'planet', count: 3 });
    expect(one(['planet', 'planet', 'void', 'void'])).toMatchObject({ symbol: 'planet', count: 4 });
  });

  it('elige el mayor pago entre comodines solos y símbolo con comodines', () => {
    // 3 comodines (1x) + 2 planetas → planeta ×5 (8x)
    expect(one(['void', 'void', 'void', 'planet', 'planet'])).toMatchObject({
      symbol: 'planet',
      count: 5,
      payCx: pay('planet', 5),
    });
    // 4 comodines (3x) + cápsula → cápsula ×5 (0,8x) es menor → paga comodín ×4
    expect(one(['void', 'void', 'void', 'void', 'capsule'])).toMatchObject({
      symbol: 'void',
      count: 4,
      payCx: pay('void', 4),
    });
  });

  it('5 comodines pagan como comodín', () => {
    expect(one(['void', 'void', 'void', 'void', 'void'])).toMatchObject({
      symbol: 'void',
      count: 5,
    });
  });

  it('3 comodines seguidos de un bloqueador pagan comodín ×3', () => {
    expect(one(['void', 'void', 'void', 'dust'])).toMatchObject({ symbol: 'void', count: 3 });
  });

  it('no sustituye a dispersor ni cometa', () => {
    expect(one(['void', 'void', 'beacon'])).toBeNull();
    expect(one(['comet', 'void', 'void'])).toBeNull();
    expect(one(['beacon', 'void', 'void', 'void'])).toBeNull();
  });
});

describe('solapes de líneas', () => {
  it('rejilla llena de planetas: las 50 líneas pagan 5 planetas', () => {
    const wins = evalGrid(gridOf('planet'));
    expect(wins).toHaveLength(50);
    expect(wins.reduce((a, w) => a + w.payCx, 0)).toBe(50 * pay('planet', 5));
  });

  it('rejilla de polvo no paga nada', () => {
    expect(evalGrid(gridOf('dust'))).toEqual([]);
  });

  it('dos símbolos distintos en filas distintas pagan por separado', () => {
    const g = gridOf('dust');
    for (let r = 0; r < 5; r++) {
      (g[r] as string[])[0] = 'moon';
      (g[r] as string[])[4] = 'star';
    }
    const wins = evalGrid(g);
    expect(wins.find((w) => w.line === 0)).toMatchObject({ symbol: 'moon', count: 5 });
    expect(wins.find((w) => w.line === 4)).toMatchObject({ symbol: 'star', count: 5 });
    expect(wins).toHaveLength(2);
  });
});
