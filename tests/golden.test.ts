/**
 * Golden tests: semillas fijas → resultados exactos.
 * Si se cambia intencionadamente la configuración, regenerar con `npx vitest run -u tests/golden.test.ts`
 * y revisar el diff de tests/golden/*.json en el commit.
 */
import { describe, expect, it } from 'vitest';
import { Xoshiro128ss, playRound, type RoundResult } from '../engine/index.ts';
import { GAME } from './helpers.ts';

const compact = (r: RoundResult) => ({
  stake: r.stake,
  win: r.totalWinCx,
  stops: r.base?.stops ?? null,
  reveal: r.base?.reveal ?? null,
  lines: r.base?.lineWins.map((w) => `${w.line}:${w.symbol}x${w.count}`) ?? [],
  collect: r.base
    ? `${r.base.instantWins.length}c|${r.base.collectors.length}k|x${r.base.coinMultiplier}|${r.base.collectedCx}`
    : null,
  respins: r.respins.map((s) => s.winCx),
  bonus: r.bonus
    ? {
        kind: r.bonus.kind,
        spins: r.bonus.spins.map((s) => `${s.multiplier}|${s.reveal ?? '-'}|${s.winCx}`),
      }
    : null,
});

describe('golden', () => {
  it('semilla 42: primeras 40 rondas base', async () => {
    const rng = new Xoshiro128ss(42);
    const out = Array.from({ length: 40 }, () =>
      compact(playRound(GAME, rng, { bet: 1000, mode: 'spin', boost: false })),
    );
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('golden/seed42-base.json');
  });

  it('semilla 42: ronda completa serializada', async () => {
    const r = playRound(GAME, new Xoshiro128ss(42), { bet: 1000, mode: 'spin', boost: false });
    await expect(JSON.stringify(r, null, 1)).toMatchFileSnapshot('golden/seed42-round0.json');
  });

  it('semilla 7: compra de Free Spins y Super Free Spins', async () => {
    const rng = new Xoshiro128ss(7);
    const out = [
      compact(playRound(GAME, rng, { bet: 100, mode: 'buyFS', boost: false })),
      compact(playRound(GAME, rng, { bet: 100, mode: 'buySFS', boost: false })),
    ];
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('golden/seed7-buy.json');
  });

  it('semilla 2026: huella de 20 000 rondas (base y boost)', () => {
    const rng = new Xoshiro128ss(2026);
    let win = 0;
    let stake = 0;
    let check = 0;
    for (let i = 0; i < 20_000; i++) {
      const r = playRound(GAME, rng, { bet: 100, mode: 'spin', boost: i % 4 === 0 });
      win += r.totalWinCx;
      stake += r.stake;
      for (const s of r.base?.stops ?? []) check = (Math.imul(check, 31) + s) >>> 0;
    }
    expect({ win, stake, check }).toMatchSnapshot();
  });

  it('misma semilla ⇒ mismo resultado (determinismo)', () => {
    const a = playRound(GAME, new Xoshiro128ss(99), { bet: 500, mode: 'buySFS', boost: false });
    const b = playRound(GAME, new Xoshiro128ss(99), { bet: 500, mode: 'buySFS', boost: false });
    expect(a).toEqual(b);
  });
});
