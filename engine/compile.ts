/**
 * Validación y compilación de la configuración a estructuras indexadas (rápidas para simular).
 */
import { randInt, type Rng } from './rng.ts';
import type { BonusKind, GameConfig, ReelSetKey, SymbolId, SymbolKind, Weighted } from './types.ts';

export interface WeightTable<T> {
  readonly values: readonly T[];
  readonly cumulative: readonly number[];
  readonly total: number;
}

export function makeWeightTable<T>(items: readonly Weighted<T>[], label: string): WeightTable<T> {
  if (items.length === 0) throw new Error(`${label}: tabla de pesos vacía`);
  const values: T[] = [];
  const cumulative: number[] = [];
  let total = 0;
  for (const it of items) {
    if (!Number.isInteger(it.weight) || it.weight <= 0) {
      throw new Error(`${label}: peso inválido ${it.weight}`);
    }
    total += it.weight;
    values.push(it.value);
    cumulative.push(total);
  }
  return { values, cumulative, total };
}

export function pickWeighted<T>(table: WeightTable<T>, rng: Rng): T {
  const r = randInt(rng, table.total);
  const cum = table.cumulative;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (r < (cum[mid] ?? 0)) hi = mid;
    else lo = mid + 1;
  }
  return table.values[lo] as T;
}

export interface CompiledBonus {
  readonly kind: BonusKind;
  readonly reveal: WeightTable<number>;
  readonly prizes: WeightTable<number>;
  readonly autoCollect: boolean;
}

export interface CompiledGame {
  readonly cfg: GameConfig;
  readonly ids: readonly SymbolId[];
  readonly index: ReadonlyMap<SymbolId, number>;
  readonly kinds: readonly SymbolKind[];
  /** pay[símbolo][n] en cx; n = 0..reels. */
  readonly pay: readonly (readonly number[])[];
  readonly mysteryIdx: number;
  readonly strips: Readonly<Record<ReelSetKey, readonly Uint8Array[]>>;
  readonly baseReveal: WeightTable<number>;
  readonly basePrizes: WeightTable<number>;
  readonly multiValues: WeightTable<number>;
  readonly bonus: Readonly<Record<BonusKind, CompiledBonus>>;
}

const REVEALABLE: readonly SymbolKind[] = ['pay', 'wild', 'instant'];

export function validateConfig(cfg: GameConfig): void {
  const err = (m: string): never => {
    throw new Error(`Config inválida: ${m}`);
  };
  if (cfg.reels < 3 || cfg.rows < 1) err('dimensiones');
  const ids = new Set<SymbolId>();
  for (const s of cfg.symbols) {
    if (ids.has(s.id)) err(`símbolo duplicado ${s.id}`);
    ids.add(s.id);
  }
  const byKind = (k: SymbolKind): number => cfg.symbols.filter((s) => s.kind === k).length;
  if (byKind('mystery') !== 1) err('debe haber exactamente un símbolo misterio');
  if (byKind('wild') < 1) err('falta comodín');
  if (byKind('scatter') < 1) err('falta dispersor');

  for (const [id, pays] of Object.entries(cfg.paytable)) {
    const s = cfg.symbols.find((x) => x.id === id);
    if (!s) err(`paytable: símbolo desconocido ${id}`);
    if (s && s.kind !== 'pay' && s.kind !== 'wild') err(`paytable: ${id} no es pagable`);
    for (const [n, v] of Object.entries(pays)) {
      const k = Number(n);
      if (!Number.isInteger(k) || k < cfg.minRun || k > cfg.reels) err(`paytable ${id}: n=${n}`);
      if (!Number.isInteger(v) || v < 0) err(`paytable ${id}: pago ${v}`);
    }
  }

  const seen = new Set<string>();
  cfg.paylines.forEach((line, i) => {
    if (line.length !== cfg.reels) err(`línea ${i + 1}: longitud`);
    for (const r of line)
      if (!Number.isInteger(r) || r < 0 || r >= cfg.rows) err(`línea ${i + 1}: fila ${r}`);
    const key = line.join(',');
    if (seen.has(key)) err(`línea ${i + 1} duplicada`);
    seen.add(key);
  });

  for (const [key, set] of Object.entries(cfg.reelSets)) {
    if (set.length !== cfg.reels) err(`tiras ${key}: nº de rodillos`);
    set.forEach((strip, r) => {
      if (strip.length < cfg.rows) err(`tira ${key}[${r}] demasiado corta`);
      for (const id of strip) if (!ids.has(id)) err(`tira ${key}[${r}]: símbolo ${id}`);
    });
  }

  const checkWeights = (label: string, items: readonly Weighted<unknown>[]): void => {
    if (items.length === 0) err(`${label}: tabla vacía`);
    for (const it of items)
      if (!Number.isInteger(it.weight) || it.weight <= 0) err(`${label}: peso ${it.weight}`);
  };
  const checkReveal = (label: string, items: readonly Weighted<SymbolId>[]): void => {
    checkWeights(label, items);
    for (const it of items) {
      const s = cfg.symbols.find((x) => x.id === it.value);
      if (!s || !REVEALABLE.includes(s.kind)) err(`${label}: revelado no permitido ${it.value}`);
    }
  };
  checkReveal('baseReveal', cfg.baseReveal);
  for (const kind of ['FS', 'SFS'] as const) {
    const b = cfg.bonus[kind];
    checkReveal(`${kind}.reveal`, b.reveal);
    if (b.startMultiplier < 1 || !Number.isInteger(b.startMultiplier))
      err(`${kind}: multiplicador`);
    if (b.multiplierStep < 0 || !Number.isInteger(b.multiplierStep)) err(`${kind}: paso`);
    if (b.retriggerExtend < 0 || !Number.isInteger(b.retriggerExtend)) err(`${kind}: extensión`);
    for (const st of b.initialStacks) {
      if (st.reel < 0 || st.reel >= cfg.reels || st.length < 1) err(`${kind}: pila inicial`);
    }
    if (b.initialStacks.length === 0) err(`${kind}: sin pilas iniciales`);
  }
  checkWeights('collect.multiValues', cfg.collect.multiValues);
  for (const m of cfg.collect.multiValues)
    if (!Number.isInteger(m.value) || m.value < 2) err(`valor de Multi ${m.value}`);
  if (!Number.isInteger(cfg.collect.maxRespins) || cfg.collect.maxRespins < 0)
    err('collect.maxRespins');
  checkWeights('baseInstantPrizes', cfg.baseInstantPrizes);
  checkWeights('FS.instantPrizes', cfg.bonus.FS.instantPrizes);
  checkWeights('SFS.instantPrizes', cfg.bonus.SFS.instantPrizes);
  for (const p of [
    ...cfg.baseInstantPrizes,
    ...cfg.bonus.FS.instantPrizes,
    ...cfg.bonus.SFS.instantPrizes,
  ]) {
    if (!Number.isInteger(p.value) || p.value <= 0) err(`premio instantáneo ${p.value}`);
  }
  for (const lv of cfg.bet.levels) {
    if (!Number.isInteger(lv) || lv <= 0 || lv % 100 !== 0) err(`nivel de apuesta ${lv}`);
  }
  if (cfg.bet.defaultLevel < 0 || cfg.bet.defaultLevel >= cfg.bet.levels.length)
    err('nivel por defecto');
  if (!Number.isInteger(cfg.bet.boostCostPercent) || cfg.bet.boostCostPercent < 100) err('boost');
  if (cfg.maxWinX <= 0) err('maxWinX');
  if (!Number.isInteger(cfg.bet.startingBalance) || cfg.bet.startingBalance < 0)
    err('saldo inicial');
  if (!Number.isInteger(cfg.bet.topUpAmount) || cfg.bet.topUpAmount <= 0) err('recarga');
}

export function compileGame(cfg: GameConfig): CompiledGame {
  validateConfig(cfg);
  const ids = cfg.symbols.map((s) => s.id);
  if (ids.length > 255) throw new Error('Demasiados símbolos');
  const index = new Map(ids.map((id, i) => [id, i] as const));
  const idx = (id: SymbolId): number => {
    const i = index.get(id);
    if (i === undefined) throw new Error(`Símbolo desconocido ${id}`);
    return i;
  };
  const kinds = cfg.symbols.map((s) => s.kind);
  const pay = cfg.symbols.map((s) => {
    const row = new Array<number>(cfg.reels + 1).fill(0);
    const def = cfg.paytable[s.id];
    if (def) for (const [n, v] of Object.entries(def)) row[Number(n)] = v;
    return row;
  });
  const strips = {} as Record<ReelSetKey, Uint8Array[]>;
  for (const key of Object.keys(cfg.reelSets) as ReelSetKey[]) {
    strips[key] = cfg.reelSets[key].map((s) => Uint8Array.from(s.map(idx)));
  }
  const revealTable = (items: readonly Weighted<SymbolId>[], label: string): WeightTable<number> =>
    makeWeightTable(
      items.map((it) => ({ value: idx(it.value), weight: it.weight })),
      label,
    );
  const bonus = {} as Record<BonusKind, CompiledBonus>;
  for (const kind of ['FS', 'SFS'] as const) {
    bonus[kind] = {
      kind,
      reveal: revealTable(cfg.bonus[kind].reveal, `${kind}.reveal`),
      prizes: makeWeightTable(cfg.bonus[kind].instantPrizes, `${kind}.prizes`),
      autoCollect: cfg.bonus[kind].autoCollect,
    };
  }
  return {
    cfg,
    ids,
    index,
    kinds,
    pay,
    mysteryIdx: kinds.indexOf('mystery'),
    strips,
    baseReveal: revealTable(cfg.baseReveal, 'baseReveal'),
    basePrizes: makeWeightTable(cfg.baseInstantPrizes, 'basePrizes'),
    multiValues: makeWeightTable(cfg.collect.multiValues, 'multiValues'),
    bonus,
  };
}
