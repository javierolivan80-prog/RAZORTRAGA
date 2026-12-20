import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config/game.ts';
import {
  Xoshiro128ss,
  advanceStacks,
  makeWeightTable,
  playRound,
  resolveStage,
  stackRows,
  toFlatGrid,
  triggeredBonus,
  type RoundResult,
} from '../engine/index.ts';
import { GAME, gridOf, withConfig } from './helpers.ts';

const only = <T>(value: T) => makeWeightTable([{ value, weight: 1 }], 'test');
const idx = (id: string): number => GAME.index.get(id) ?? -1;
const rng = () => new Xoshiro128ss(1);

describe('símbolo misterio', () => {
  it('todas las posiciones misterio revelan el mismo símbolo', () => {
    const g = gridOf('dust', {
      '0,0': 'nebula',
      '1,0': 'nebula',
      '2,0': 'nebula',
      '4,4': 'nebula',
    });
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('moon')),
      only(100),
      1,
      rng(),
    );
    expect(out.stage.reveal).toBe('moon');
    expect(out.stage.grid[0]?.[0]).toBe('moon');
    expect(out.stage.grid[4]?.[4]).toBe('moon');
    expect(out.stage.mysteryMask[2]?.[0]).toBe(true);
    expect(out.stage.mysteryMask[3]?.[0]).toBe(false);
    expect(out.stage.reelGrid[0]?.[0]).toBe('nebula');
    // 3 lunas en la línea 1
    expect(out.stage.lineWins).toEqual([
      {
        line: 0,
        symbol: 'moon',
        count: 3,
        positions: [
          [0, 0],
          [1, 0],
          [2, 0],
        ],
        payCx: 60,
      },
    ]);
  });

  it('sin misterios no hay revelado', () => {
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, gridOf('dust')),
      [],
      only(idx('moon')),
      only(100),
      1,
      rng(),
    );
    expect(out.stage.reveal).toBeNull();
  });

  it('revelar cometas da un premio instantáneo por posición', () => {
    const g = gridOf('dust', { '1,1': 'nebula', '1,2': 'nebula', '3,3': 'nebula' });
    const out = resolveStage(
      GAME,
      'fs',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('comet')),
      only(250),
      4,
      rng(),
    );
    expect(out.stage.instantWins).toEqual([
      { reel: 1, row: 1, prizeCx: 250 },
      { reel: 1, row: 2, prizeCx: 250 },
      { reel: 3, row: 3, prizeCx: 250 },
    ]);
    expect(out.stage.winCx).toBe(3 * 250 * 4);
  });

  it('revelar comodines forma líneas', () => {
    const g = gridOf('dust', {
      '0,0': 'star',
      '1,0': 'nebula',
      '2,0': 'star',
      '3,0': 'nebula',
      '4,0': 'star',
    });
    const out = resolveStage(
      GAME,
      'fs',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('void')),
      only(100),
      1,
      rng(),
    );
    expect(out.stage.lineWins[0]).toMatchObject({ symbol: 'star', count: 5 });
  });

  it('las pilas tapan lo que hay debajo (un dispersor tapado no cuenta)', () => {
    const g = gridOf('dust', { '1,2': 'beacon', '0,0': 'beacon' });
    const out = resolveStage(
      GAME,
      'fs',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [{ reel: 1, top: 0, bottom: 4 }],
      only(idx('capsule')),
      only(100),
      2,
      rng(),
    );
    expect(out.scatterCount).toBe(1);
    expect(out.scatterReels).toEqual([0]);
    expect(out.stage.mysteryMask[1]).toEqual([true, true, true, true, true]);
  });

  it('el multiplicador se aplica a líneas y cometas', () => {
    const g = gridOf('dust', {
      '0,0': 'planet',
      '1,0': 'planet',
      '2,0': 'planet',
      '4,4': 'nebula',
    });
    const out = resolveStage(
      GAME,
      'fs',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('comet')),
      only(500),
      6,
      rng(),
    );
    expect(out.stage.winCx).toBe((80 + 500) * 6);
  });
});

describe('pilas de misterio (nudge)', () => {
  it('stackRows recorta a la rejilla', () => {
    expect(stackRows({ reel: 0, top: -2, bottom: 1 }, 5)).toEqual([0, 1]);
    expect(stackRows({ reel: 0, top: 3, bottom: 7 }, 5)).toEqual([3, 4]);
  });

  it('cada tirada baja todas las pilas una fila y elimina las que salen', () => {
    let s = [{ reel: 1, top: 0, bottom: 4 }];
    const seen: number[][] = [];
    while (s.length) {
      seen.push(stackRows(s[0] ?? { reel: 1, top: 9, bottom: 9 }, 5));
      s = advanceStacks(s, [], 3, 5);
    }
    expect(seen).toEqual([[0, 1, 2, 3, 4], [1, 2, 3, 4], [2, 3, 4], [3, 4], [4]]);
  });

  it('un dispersor alarga la pila de su rodillo por arriba', () => {
    const after = advanceStacks([{ reel: 1, top: 2, bottom: 4 }], [1], 3, 5);
    expect(after).toEqual([{ reel: 1, top: 0, bottom: 5 }]);
  });

  it('un dispersor en un rodillo sin pila crea una nueva que entra por arriba', () => {
    const after = advanceStacks([{ reel: 1, top: 2, bottom: 4 }], [4], 3, 5);
    expect(after).toEqual([
      { reel: 1, top: 3, bottom: 5 },
      { reel: 4, top: 0, bottom: 2 },
    ]);
  });
});

describe('disparo de bonus', () => {
  it.each([
    [2, 0, null],
    [3, 0, 'FS'],
    [4, 0, 'FS'],
    [2, 1, null],
    [3, 1, 'SFS'],
    [4, 1, 'SFS'],
  ] as const)('%i dispersores (de ellos %i prima) → %s', (total, prime, expected) => {
    expect(triggeredBonus(GAME, total, prime)).toBe(expected);
  });

  it('3 balizas en la rejilla base disparan Free Spins (C8)', () => {
    const g = gridOf('dust', { '0,0': 'beacon', '2,2': 'beacon', '4,4': 'beacon' });
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('moon')),
      only(100),
      1,
      rng(),
    );
    expect(triggeredBonus(GAME, out.scatterCount, out.superCount)).toBe('FS');
  });

  it('2 balizas + 1 baliza prima disparan Super Free Spins (C9)', () => {
    const g = gridOf('dust', { '0,0': 'beacon', '2,2': 'beaconPrime', '4,4': 'beacon' });
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      toFlatGrid(GAME, g),
      [],
      only(idx('moon')),
      only(100),
      1,
      rng(),
    );
    expect(triggeredBonus(GAME, out.scatterCount, out.superCount)).toBe('SFS');
  });
});

function checkBonus(r: RoundResult): void {
  const b = r.bonus;
  if (!b) throw new Error('sin bonus');
  const cfgB = GAME_CONFIG.bonus[b.kind];
  let mult = cfgB.startMultiplier;
  b.spins.forEach((s, i) => {
    expect(s.index).toBe(i);
    expect(s.multiplier).toBe(mult);
    expect(s.multiplierAfter).toBe(mult + cfgB.multiplierStep);
    mult = s.multiplierAfter;
    const coins = s.instantWins.reduce((a, w) => a + w.prizeCx, 0);
    const multi = s.multis.reduce((a, m) => a + m.value, 0) || 1;
    expect(s.coinMultiplier).toBe(multi);
    // En bonus las monedas se cobran solas (A22) y no hay respins.
    expect(s.collectedCx).toBe(coins * multi);
    expect(s.respinAwarded).toBe(false);
    const raw = s.lineWins.reduce((a, w) => a + w.payCx, 0) + s.collectedCx;
    expect(s.winCx).toBe(raw * s.multiplier);
    // Las celdas cubiertas por pilas son misterio.
    for (const st of s.stacksBefore)
      for (const f of stackRows(st, 5)) expect(s.mysteryMask[st.reel]?.[f]).toBe(true);
    if (i > 0) expect(s.stacksBefore).toEqual(b.spins[i - 1]?.stacksAfter);
    const last = i === b.spins.length - 1;
    if (!last) expect(s.stacksAfter.length).toBeGreaterThan(0);
    else if (!r.capped) expect(s.stacksAfter).toEqual([]);
  });
  expect(b.endMultiplier).toBe(mult);
  if (!r.capped) expect(b.winCx).toBe(b.spins.reduce((a, s) => a + s.winCx, 0));
}

describe('Free Spins y Super Free Spins', () => {
  it('FS empiezan con los rodillos 2 y 4 llenos de misterio y x2 (C10, A12)', () => {
    const r = playRound(GAME, new Xoshiro128ss(5), { bet: 100, mode: 'buyFS', boost: false });
    expect(r.bonus?.kind).toBe('FS');
    expect(r.bonus?.spins[0]?.stacksBefore).toEqual([
      { reel: 1, top: 0, bottom: 4 },
      { reel: 3, top: 0, bottom: 4 },
    ]);
    expect(r.bonus?.spins[0]?.multiplier).toBe(2);
    expect(r.stake).toBe(100 * 100);
    expect(r.base).toBeNull();
  });

  it('SFS empiezan en x10 (C13) y cuestan 250x (C14)', () => {
    const r = playRound(GAME, new Xoshiro128ss(5), { bet: 100, mode: 'buySFS', boost: false });
    expect(r.bonus?.kind).toBe('SFS');
    expect(r.bonus?.spins[0]?.multiplier).toBe(10);
    expect(r.stake).toBe(250 * 100);
  });

  it('sin retriggers el bonus dura exactamente 5 tiradas (pilas de 5 bajando 1 por tirada)', () => {
    let found = 0;
    for (let seed = 0; seed < 400 && found < 10; seed++) {
      const r = playRound(GAME, new Xoshiro128ss(seed), { bet: 100, mode: 'buyFS', boost: false });
      const retr = r.bonus?.spins.reduce((a, s) => a + s.retriggers, 0) ?? 0;
      if (retr === 0 && !r.capped) {
        found++;
        expect(r.bonus?.spins).toHaveLength(5);
        expect(r.bonus?.endMultiplier).toBe(12);
      }
    }
    expect(found).toBe(10);
  });

  it('los retriggers alargan el bonus', () => {
    let checked = 0;
    for (let seed = 0; seed < 2000 && checked < 10; seed++) {
      const r = playRound(GAME, new Xoshiro128ss(seed), { bet: 100, mode: 'buyFS', boost: false });
      const retr = r.bonus?.spins.reduce((a, s) => a + s.retriggers, 0) ?? 0;
      if (retr > 0 && !r.capped) {
        checked++;
        expect(r.bonus?.spins.length).toBeGreaterThan(5);
      }
    }
    expect(checked).toBe(10);
  });

  it('invariantes de bonus en 300 bonus comprados y 300 disparados', () => {
    for (let seed = 0; seed < 300; seed++) {
      checkBonus(
        playRound(GAME, new Xoshiro128ss(seed), {
          bet: 100,
          mode: seed % 2 ? 'buyFS' : 'buySFS',
          boost: false,
        }),
      );
    }
    const g = new Xoshiro128ss(77);
    let n = 0;
    while (n < 300) {
      const r = playRound(GAME, g, { bet: 100, mode: 'spin', boost: false });
      if (r.bonus) {
        n++;
        checkBonus(r);
        expect(r.bonus.bought).toBe(false);
        // El disparo lo hace la última fase (giro o respin del Colector).
        const last = r.respins.at(-1) ?? r.base;
        const sc = last?.scatters ?? [];
        expect(sc.length).toBeGreaterThanOrEqual(3);
        expect(r.bonus.kind).toBe(sc.some((s) => s.symbol === 'beaconPrime') ? 'SFS' : 'FS');
      } else {
        for (const st of [r.base, ...r.respins]) expect((st?.scatters.length ?? 0) < 3).toBe(true);
      }
      checkRespins(r);
    }
  });
});

function checkRespins(r: RoundResult): void {
  const chain = r.base ? [r.base, ...r.respins] : [];
  chain.forEach((st, i) => {
    const coins = st.instantWins.reduce((a, w) => a + w.prizeCx, 0);
    const collects = coins > 0 && st.collectors.length > 0;
    expect(st.collectedCx).toBe(collects ? coins * st.coinMultiplier : 0);
    expect(st.respinAwarded).toBe(collects);
    // Cada respin existe porque la fase anterior lo concedió.
    if (i > 0) expect(chain[i - 1]?.respinAwarded).toBe(true);
  });
  expect(r.respins.length).toBeLessThanOrEqual(GAME_CONFIG.collect.maxRespins);
}

describe('Colector, Multi y respins (A20, A21)', () => {
  const coinGrid = (extra: Record<string, string>) =>
    toFlatGrid(GAME, gridOf('dust', { '0,0': 'comet', '1,2': 'comet', ...extra }));
  it('sin Colector las monedas del juego base no pagan ni dan respin', () => {
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      coinGrid({}),
      [],
      only(idx('moon')),
      only(300),
      1,
      rng(),
      false,
    );
    expect(out.stage.instantWins).toHaveLength(2);
    expect(out.stage.collectedCx).toBe(0);
    expect(out.stage.winCx).toBe(0);
    expect(out.stage.respinAwarded).toBe(false);
  });
  it('el Colector recoge todas las monedas y concede respin', () => {
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      coinGrid({ '4,3': 'collector' }),
      [],
      only(idx('moon')),
      only(300),
      1,
      rng(),
      false,
    );
    expect(out.stage.collectors).toEqual([{ reel: 4, row: 3 }]);
    expect(out.stage.collectedCx).toBe(600);
    expect(out.stage.winCx).toBe(600);
    expect(out.stage.respinAwarded).toBe(true);
  });
  it('Colector sin monedas no da nada', () => {
    const g = toFlatGrid(GAME, gridOf('dust', { '4,3': 'collector' }));
    const out = resolveStage(
      GAME,
      'base',
      [0, 0, 0, 0, 0],
      g,
      [],
      only(idx('moon')),
      only(300),
      1,
      rng(),
      false,
    );
    expect(out.stage.respinAwarded).toBe(false);
    expect(out.stage.winCx).toBe(0);
  });
  it('los Multi se suman y multiplican solo las monedas', () => {
    const game = withConfig({
      collect: { multiValues: [{ value: 5, weight: 1 }], maxRespins: 10 },
    });
    const g = toFlatGrid(
      game,
      gridOf('dust', { '0,0': 'comet', '2,1': 'multi', '3,4': 'multi', '4,0': 'collector' }),
    );
    const out = resolveStage(
      game,
      'base',
      [0, 0, 0, 0, 0],
      g,
      [],
      only(idx('moon')),
      only(200),
      1,
      rng(),
      false,
    );
    expect(out.stage.multis.map((m) => m.value)).toEqual([5, 5]);
    expect(out.stage.coinMultiplier).toBe(10);
    expect(out.stage.collectedCx).toBe(2000);
  });
  it('en bonus (autocobro) las monedas pagan × Multi × multiplicador de bonus', () => {
    const game = withConfig({
      collect: { multiValues: [{ value: 3, weight: 1 }], maxRespins: 10 },
    });
    const g = toFlatGrid(game, gridOf('dust', { '0,0': 'comet', '4,1': 'multi' }));
    const out = resolveStage(
      game,
      'fs',
      [0, 0, 0, 0, 0],
      g,
      [],
      only(idx('moon')),
      only(100),
      4,
      rng(),
      true,
    );
    expect(out.stage.winCx).toBe(100 * 3 * 4);
    expect(out.stage.respinAwarded).toBe(false);
  });
  it('las rondas encadenan respins válidos (10 000 rondas)', () => {
    const g = new Xoshiro128ss(99);
    let respins = 0;
    for (let i = 0; i < 10_000; i++) {
      const r = playRound(GAME, g, { bet: 100, mode: 'spin', boost: i % 3 === 0 });
      checkRespins(r);
      respins += r.respins.length;
    }
    expect(respins).toBeGreaterThan(50);
  });
});

describe('tope de premio', () => {
  it('limita el premio total a maxWinX y marca la ronda', () => {
    const game = withConfig({ maxWinX: 5 });
    let capped = 0;
    for (let seed = 0; seed < 200; seed++) {
      const r = playRound(game, new Xoshiro128ss(seed), { bet: 100, mode: 'buySFS', boost: false });
      expect(r.totalWinCx).toBeLessThanOrEqual(500);
      if (r.capped) {
        capped++;
        expect(r.totalWinCx).toBe(500);
        expect(r.totalWin).toBe(500);
      }
    }
    expect(capped).toBeGreaterThan(0);
  });
});

describe('apuesta y costes', () => {
  it('rechaza apuestas fuera de los niveles', () => {
    expect(() => playRound(GAME, rng(), { bet: 150, mode: 'spin', boost: false })).toThrow(
      RangeError,
    );
  });

  it('Boost cuesta ×1,2 y no aplica a compras', () => {
    expect(playRound(GAME, rng(), { bet: 1000, mode: 'spin', boost: true }).stake).toBe(1200);
    expect(() => playRound(GAME, rng(), { bet: 1000, mode: 'buyFS', boost: true })).toThrow(
      RangeError,
    );
  });

  it('Boost usa sus propias tiras', () => {
    expect(playRound(GAME, rng(), { bet: 1000, mode: 'spin', boost: true }).base?.reelSet).toBe(
      'boost',
    );
    expect(playRound(GAME, rng(), { bet: 1000, mode: 'spin', boost: false }).base?.reelSet).toBe(
      'base',
    );
  });

  it('el premio escala con la apuesta (misma semilla)', () => {
    const a = playRound(GAME, new Xoshiro128ss(3), { bet: 100, mode: 'buyFS', boost: false });
    const b = playRound(GAME, new Xoshiro128ss(3), { bet: 10000, mode: 'buyFS', boost: false });
    expect(b.totalWinCx).toBe(a.totalWinCx);
    expect(b.totalWin).toBe(a.totalWin * 100);
  });
});
