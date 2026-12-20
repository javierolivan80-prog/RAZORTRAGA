/**
 * Ronda completa: giro base (o compra) + bonus. Función pura de (config compilada, RNG, petición).
 */
import { pickWeighted, type CompiledGame, type WeightTable } from './compile.ts';
import { randInt } from './rng.ts';
import type { Rng } from './rng.ts';
import { evaluateLines, fromFlatGrid, type FlatGrid } from './evaluate.ts';
import type {
  BonusKind,
  BonusResult,
  FreeSpinResult,
  CellPos,
  InstantWin,
  MultiCell,
  MysteryStack,
  ReelSetKey,
  RoundRequest,
  RoundResult,
  StageResult,
} from './types.ts';

interface StageOutput {
  readonly stage: StageResult;
  readonly scatterCount: number;
  readonly superCount: number;
  readonly scatterReels: readonly number[];
}

/** Para los rodillos en posiciones aleatorias uniformes. */
export function spinReels(
  c: CompiledGame,
  set: ReelSetKey,
  rng: Rng,
): { stops: number[]; grid: FlatGrid } {
  const { reels, rows } = c.cfg;
  const strips = c.strips[set];
  const grid = new Uint8Array(reels * rows);
  const stops: number[] = [];
  for (let r = 0; r < reels; r++) {
    const strip = strips[r] as Uint8Array;
    const stop = randInt(rng, strip.length);
    stops.push(stop);
    for (let f = 0; f < rows; f++) grid[r * rows + f] = strip[(stop + f) % strip.length] ?? 0;
  }
  return { stops, grid };
}

/** Filas visibles de una pila. */
export function stackRows(st: MysteryStack, rows: number): number[] {
  const out: number[] = [];
  for (let f = Math.max(0, st.top); f <= Math.min(rows - 1, st.bottom); f++) out.push(f);
  return out;
}

/**
 * Resuelve una fase: aplica capa de pilas, revela misterios, evalúa líneas, monedas, Multi,
 * Colector y dispersores.
 *
 * Monedas: cada una recibe un valor de `prizes`. Se cobran (Σ valores × Σ Multi visibles, o ×1)
 * si `autoCollect` (bonus) o si hay al menos un Colector visible; en ese caso el Colector concede
 * un respin. Sin Colector (juego base) las monedas no pagan.
 */
export function resolveStage(
  c: CompiledGame,
  set: ReelSetKey,
  stops: readonly number[],
  reelGridFlat: FlatGrid,
  stacks: readonly MysteryStack[],
  reveal: WeightTable<number>,
  prizes: WeightTable<number>,
  multiplier: number,
  rng: Rng,
  autoCollect = true,
): StageOutput {
  const { reels, rows } = c.cfg;
  const grid = Uint8Array.from(reelGridFlat);
  for (const st of stacks)
    for (const f of stackRows(st, rows)) grid[st.reel * rows + f] = c.mysteryIdx;

  const mask: boolean[][] = [];
  let anyMystery = false;
  for (let r = 0; r < reels; r++) {
    const col: boolean[] = [];
    for (let f = 0; f < rows; f++) {
      const m = grid[r * rows + f] === c.mysteryIdx;
      anyMystery ||= m;
      col.push(m);
    }
    mask.push(col);
  }

  let revealIdx = -1;
  if (anyMystery) {
    revealIdx = pickWeighted(reveal, rng);
    for (let i = 0; i < grid.length; i++) if (grid[i] === c.mysteryIdx) grid[i] = revealIdx;
  }

  const lineWins = evaluateLines(c, grid);
  let baseCx = 0;
  for (const lw of lineWins) baseCx += lw.payCx;

  const instantWins: InstantWin[] = [];
  const multis: MultiCell[] = [];
  const collectors: CellPos[] = [];
  const scatters: { reel: number; row: number; symbol: string }[] = [];
  let scatterCount = 0;
  let superCount = 0;
  const scatterReels: number[] = [];
  let coinSum = 0;
  let multiSum = 0;
  for (let r = 0; r < reels; r++) {
    for (let f = 0; f < rows; f++) {
      const s = grid[r * rows + f] ?? 0;
      const kind = c.kinds[s];
      if (kind === 'instant') {
        const prizeCx = pickWeighted(prizes, rng);
        instantWins.push({ reel: r, row: f, prizeCx });
        coinSum += prizeCx;
      } else if (kind === 'multi') {
        const value = pickWeighted(c.multiValues, rng);
        multis.push({ reel: r, row: f, value });
        multiSum += value;
      } else if (kind === 'collector') {
        collectors.push({ reel: r, row: f });
      } else if (kind === 'scatter' || kind === 'superScatter') {
        scatters.push({ reel: r, row: f, symbol: c.ids[s] ?? '?' });
        scatterCount++;
        if (kind === 'superScatter') superCount++;
        scatterReels.push(r);
      }
    }
  }
  const coinMultiplier = multiSum > 0 ? multiSum : 1;
  const collects = coinSum > 0 && (autoCollect || collectors.length > 0);
  const collectedCx = collects ? coinSum * coinMultiplier : 0;
  baseCx += collectedCx;

  const stage: StageResult = {
    reelSet: set,
    stops: [...stops],
    reelGrid: fromFlatGrid(c, reelGridFlat),
    mysteryMask: mask,
    reveal: revealIdx >= 0 ? (c.ids[revealIdx] ?? null) : null,
    grid: fromFlatGrid(c, grid),
    lineWins,
    instantWins,
    multis,
    collectors,
    coinMultiplier,
    collectedCx,
    respinAwarded: collects && !autoCollect && collectors.length > 0,
    scatters,
    multiplier,
    winCx: baseCx * multiplier,
  };
  return { stage, scatterCount, superCount, scatterReels };
}

/** Aplica retriggers (alargan pilas) y desplaza todas las pilas una fila hacia abajo. */
export function advanceStacks(
  stacks: readonly MysteryStack[],
  scatterReels: readonly number[],
  extend: number,
  rows: number,
): MysteryStack[] {
  const next = stacks.map((s) => ({ ...s }));
  if (extend > 0) {
    for (const reel of scatterReels) {
      const existing = next.find((s) => s.reel === reel);
      if (existing) existing.top -= extend;
      else next.push({ reel, top: -1, bottom: extend - 2 });
    }
  }
  return next
    .map((s) => ({ reel: s.reel, top: s.top + 1, bottom: s.bottom + 1 }))
    .filter((s) => s.top <= rows - 1 && s.bottom >= 0)
    .sort((a, b) => a.reel - b.reel);
}

export function triggeredBonus(
  c: CompiledGame,
  scatterCount: number,
  superCount: number,
): BonusKind | null {
  if (scatterCount < c.cfg.trigger.scatters) return null;
  return superCount >= c.cfg.trigger.superScatters ? 'SFS' : 'FS';
}

function playBonus(
  c: CompiledGame,
  kind: BonusKind,
  bought: boolean,
  rng: Rng,
  remainingCx: number,
): { bonus: BonusResult; capped: boolean } {
  const cfgB = c.cfg.bonus[kind];
  const comp = c.bonus[kind];
  const { rows } = c.cfg;
  let stacks: MysteryStack[] = cfgB.initialStacks.map((s) => ({
    reel: s.reel,
    top: rows - s.length,
    bottom: rows - 1,
  }));
  let multiplier = cfgB.startMultiplier;
  const spins: FreeSpinResult[] = [];
  let winCx = 0;
  let capped = false;
  while (stacks.length > 0 && spins.length < cfgB.maxSpins) {
    const { stops, grid } = spinReels(c, cfgB.reelSet, rng);
    const out = resolveStage(
      c,
      cfgB.reelSet,
      stops,
      grid,
      stacks,
      comp.reveal,
      comp.prizes,
      multiplier,
      rng,
      comp.autoCollect,
    );
    const after = advanceStacks(stacks, out.scatterReels, cfgB.retriggerExtend, rows);
    const nextMult = multiplier + cfgB.multiplierStep;
    spins.push({
      ...out.stage,
      index: spins.length,
      stacksBefore: stacks,
      stacksAfter: after,
      retriggers: out.scatterReels.length,
      multiplierAfter: nextMult,
    });
    winCx += out.stage.winCx;
    stacks = after;
    multiplier = nextMult;
    if (winCx >= remainingCx) {
      capped = true;
      break;
    }
  }
  return {
    bonus: {
      kind,
      bought,
      startMultiplier: cfgB.startMultiplier,
      endMultiplier: multiplier,
      spins,
      winCx,
    },
    capped,
  };
}

export function stakeFor(c: CompiledGame, req: RoundRequest): number {
  switch (req.mode) {
    case 'spin':
      return req.boost ? (req.bet * c.cfg.bet.boostCostPercent) / 100 : req.bet;
    case 'buyFS':
      return req.bet * c.cfg.buyCost.FS;
    case 'buySFS':
      return req.bet * c.cfg.buyCost.SFS;
  }
}

export function playRound(c: CompiledGame, rng: Rng, req: RoundRequest): RoundResult {
  if (!c.cfg.bet.levels.includes(req.bet)) throw new RangeError(`Apuesta no permitida: ${req.bet}`);
  if (req.boost && req.mode !== 'spin') throw new RangeError('Boost solo aplica a giros normales');
  const stake = stakeFor(c, req);
  if (!Number.isInteger(stake)) throw new RangeError('Coste no entero');
  const maxCx = c.cfg.maxWinX * 100;

  let base: StageResult | null = null;
  const respins: StageResult[] = [];
  let bonusKind: BonusKind | null = null;
  let bought = false;
  let totalCx = 0;
  let capped = false;

  if (req.mode === 'spin') {
    const set: ReelSetKey = req.boost ? 'boost' : 'base';
    // Giro pagado + respins del Colector (gratis, mismas tiras). El primer disparo de bonus corta la cadena.
    for (let k = 0; k <= c.cfg.collect.maxRespins; k++) {
      const { stops, grid } = spinReels(c, set, rng);
      const out = resolveStage(c, set, stops, grid, [], c.baseReveal, c.basePrizes, 1, rng, false);
      if (k === 0) base = out.stage;
      else respins.push(out.stage);
      totalCx += out.stage.winCx;
      bonusKind = triggeredBonus(c, out.scatterCount, out.superCount);
      if (bonusKind || !out.stage.respinAwarded || totalCx >= maxCx) break;
    }
  } else {
    bonusKind = req.mode === 'buyFS' ? 'FS' : 'SFS';
    bought = true;
  }

  let bonus: BonusResult | null = null;
  if (totalCx >= maxCx) {
    capped = true;
  } else if (bonusKind) {
    const res = playBonus(c, bonusKind, bought, rng, maxCx - totalCx);
    bonus = res.bonus;
    totalCx += res.bonus.winCx;
    capped = res.capped;
  }
  if (totalCx >= maxCx) {
    capped = true;
    totalCx = maxCx;
  }
  return {
    request: req,
    stake,
    base,
    respins,
    bonus,
    totalWinCx: totalCx,
    totalWin: (totalCx * req.bet) / 100,
    capped,
  };
}
