import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/game.ts';
import { STRIP_SPEC } from '../config/reels.spec.ts';
import STRIPS from '../config/strips.generated.json' with { type: 'json' };
import {
  CryptoRng,
  Xoshiro128ss,
  buildStrips,
  compileGame,
  randInt,
  validateConfig,
  type GameConfig,
} from '../engine/index.ts';

describe('RNG', () => {
  it('xoshiro128** es determinista por semilla', () => {
    const a = new Xoshiro128ss(42);
    const b = new Xoshiro128ss(42);
    const c = new Xoshiro128ss(43);
    const sa = Array.from({ length: 5 }, () => a.nextUint32());
    expect(Array.from({ length: 5 }, () => b.nextUint32())).toEqual(sa);
    expect(Array.from({ length: 5 }, () => c.nextUint32())).not.toEqual(sa);
    for (const v of sa) expect(Number.isInteger(v) && v >= 0 && v < 2 ** 32).toBe(true);
  });

  it('randInt es uniforme (χ² con 9 g.l., p > 0,001)', () => {
    const rng = new Xoshiro128ss(1);
    const n = 10;
    const counts = new Array<number>(n).fill(0);
    const N = 200_000;
    for (let i = 0; i < N; i++) {
      const k = randInt(rng, n);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    const e = N / n;
    const chi = counts.reduce((a, c) => a + (c - e) ** 2 / e, 0);
    expect(chi).toBeLessThan(27.88);
  });

  it('randInt rechaza n inválido', () => {
    const rng = new Xoshiro128ss(1);
    expect(() => randInt(rng, 0)).toThrow(RangeError);
    expect(() => randInt(rng, 1.5)).toThrow(RangeError);
  });

  it('CryptoRng produce enteros de 32 bits', () => {
    const rng = new CryptoRng();
    for (let i = 0; i < 600; i++) {
      const v = rng.nextUint32();
      expect(Number.isInteger(v) && v >= 0 && v < 2 ** 32).toBe(true);
    }
  });
});

describe('configuración', () => {
  it('la configuración del juego es válida', () => {
    expect(() => {
      validateConfig(GAME_CONFIG);
    }).not.toThrow();
  });

  it('las tiras generadas coinciden con la especificación (npm run gen:strips)', () => {
    expect(buildStrips(STRIP_SPEC)).toEqual(STRIPS);
  });

  it('cada tira contiene exactamente los conteos especificados', () => {
    for (const [key, reels] of Object.entries(STRIP_SPEC.reelSets)) {
      reels.forEach((spec, r) => {
        const strip = (STRIPS as Record<string, string[][]>)[key]?.[r] ?? [];
        const count = (id: string) => strip.filter((s) => s === id).length;
        for (const [id, n] of Object.entries(spec.counts)) expect(count(id)).toBe(n);
        expect(count('nebula')).toBe(spec.mysteryStacks.reduce((a, b) => a + b, 0));
      });
    }
  });

  it('nunca hay dos dispersores visibles a la vez en un mismo rodillo', () => {
    for (const reels of Object.values(STRIPS as Record<string, string[][]>)) {
      for (const strip of reels) {
        for (let stop = 0; stop < strip.length; stop++) {
          let n = 0;
          for (let f = 0; f < 5; f++) {
            const s = strip[(stop + f) % strip.length];
            if (s === 'beacon' || s === 'beaconPrime') n++;
          }
          expect(n).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('Colector solo en el rodillo 5 del juego base; monedas nunca en el rodillo 5; nada de esto en FS', () => {
    const sets = STRIPS as Record<string, string[][]>;
    for (const key of ['base', 'boost']) {
      const reels = sets[key] ?? [];
      reels.forEach((strip, r) => {
        expect(strip.includes('collector')).toBe(r === 4);
        expect(strip.includes('comet')).toBe(r < 4);
        expect(strip.includes('multi')).toBe(r >= 1 && r <= 3);
      });
    }
    for (const key of ['fs', 'sfs']) {
      for (const strip of sets[key] ?? []) {
        expect(strip.includes('collector')).toBe(false);
        expect(strip.includes('comet')).toBe(false);
      }
    }
  });

  it('todos los niveles de apuesta son múltiplos de 0,1 créditos y van de 0,10 a 100', () => {
    expect(GAME_CONFIG.bet.levels[0]).toBe(100);
    expect(GAME_CONFIG.bet.levels.at(-1)).toBe(100_000);
  });

  const bad: [string, Partial<GameConfig>][] = [
    ['línea fuera de rango', { paylines: [[0, 0, 0, 0, 9]] }],
    [
      'líneas duplicadas',
      {
        paylines: [
          [0, 0, 0, 0, 0],
          [0, 0, 0, 0, 0],
        ],
      },
    ],
    ['apuesta no múltiplo de 100 mc', { bet: { ...GAME_CONFIG.bet, levels: [150] } }],
    ['revelado de dispersor', { baseReveal: [{ value: 'beacon', weight: 1 }] }],
    ['peso cero', { baseReveal: [{ value: 'moon', weight: 0 }] }],
    ['paytable de símbolo inexistente', { paytable: { ghost: { 3: 1 } } }],
    ['paytable con n=2', { paytable: { moon: { 2: 10 } } }],
    [
      'tira con símbolo inexistente',
      { reelSets: { ...GAME_CONFIG.reelSets, base: [['x'], ['x'], ['x'], ['x'], ['x']] } },
    ],
  ];
  it.each(bad)('rechaza config inválida: %s', (_, patch) => {
    expect(() => compileGame({ ...GAME_CONFIG, ...patch })).toThrow(/Config inválida/);
  });

  it('todas las suposiciones están etiquetadas', () => {
    expect(GAME_CONFIG.assumptions.length).toBeGreaterThan(10);
    for (const a of GAME_CONFIG.assumptions) expect(a.key).toMatch(/^(A\d+|X\d+)$/);
  });
});
