/**
 * Lectura "por dentro" de una ronda: qué técnicas de las tragaperras reales actúan en ella.
 * Puro y determinista: no decide nada, solo clasifica un resultado que el motor ya decidió.
 *
 *  - Pérdida disfrazada de victoria (LDW): la ronda paga algo, pero ≤ lo apostado.
 *    (Criterio de la UKGC 2021: retorno igual o inferior a la apuesta.)
 *  - Casi-premio (near-miss): quedaron a la vista `scatters − 1` dispersores y no hubo bonus.
 *  - Anticipación: rodillos que, en una tragaperras real, girarían más despacio porque ya hay
 *    `scatters − 1` dispersores a la vista. Es solo presentación: el resultado ya está fijado.
 */
import type { CompiledGame } from './compile.ts';
import type { RoundResult, StageResult } from './types.ts';

/** true si la ronda devuelve algo pero no más que lo apostado. */
export function isLossDisguisedAsWin(r: Pick<RoundResult, 'totalWin' | 'stake'>): boolean {
  return r.totalWin > 0 && r.totalWin <= r.stake;
}

/** true si la ronda devuelve más que lo apostado (ganancia neta real). */
export function isNetWin(r: Pick<RoundResult, 'totalWin' | 'stake'>): boolean {
  return r.totalWin > r.stake;
}

/** Dispersores visibles de una fase. */
export function scatterCount(stage: Pick<StageResult, 'scatters'>): number {
  return stage.scatters.length;
}

/** Casi-premio: alguna fase base (o respin) mostró exactamente `scatters − 1` dispersores y no hubo bonus. */
export function isNearMiss(c: CompiledGame, r: RoundResult): boolean {
  if (r.bonus || !r.base) return false;
  const need = c.cfg.trigger.scatters;
  return [r.base, ...r.respins].some((s) => scatterCount(s) === need - 1);
}

/**
 * Rodillos que reciben anticipación: los que quedan por parar cuando, contando de izquierda a derecha,
 * ya hay `need − 1` dispersores a la vista. Devuelve índices de rodillo en orden.
 */
export function anticipationReels(
  scatters: readonly { readonly reel: number }[],
  reels: number,
  need: number,
): number[] {
  if (need < 2) return [];
  const perReel = new Array<number>(reels).fill(0);
  for (const s of scatters)
    if (s.reel >= 0 && s.reel < reels) perReel[s.reel] = (perReel[s.reel] ?? 0) + 1;
  let seen = 0;
  for (let r = 0; r < reels; r++) {
    seen += perReel[r] ?? 0;
    if (seen >= need - 1) {
      const out: number[] = [];
      for (let k = r + 1; k < reels; k++) out.push(k);
      return out;
    }
  }
  return [];
}

// ---------------------------------------------------------------------------- registro de la verdad

/** Contadores de sesión que la capa de transparencia enseña al jugador. Serializable. */
export interface TruthLog {
  rounds: number;
  /** Σ coste en mc. */
  staked: number;
  /** Σ premio en mc. */
  won: number;
  /** Rondas con algún premio. */
  hits: number;
  /** Rondas con ganancia neta (premio > coste). */
  netWins: number;
  ldw: number;
  /** mc devueltos en rondas LDW (para mostrar cuánto se perdió mientras sonaba a premio). */
  ldwReturned: number;
  /** mc apostados en rondas LDW. */
  ldwStaked: number;
  nearMiss: number;
  /** Rondas en las que hubo anticipación de rodillos. */
  anticipations: number;
  bonuses: number;
  bonusBuys: number;
  /** mc gastados en compras de bonus. */
  bonusBuyCost: number;
  /** mc devueltos por bonus comprados. */
  bonusBuyReturn: number;
  turboRounds: number;
  autoplayRounds: number;
  /** Veces que el jugador pulsó para parar los rodillos. */
  slamStops: number;
  /** Tiempo de juego acumulado (ms) en sesiones anteriores a la actual. */
  playedMs: number;
}

export const emptyTruthLog = (): TruthLog => ({
  rounds: 0,
  staked: 0,
  won: 0,
  hits: 0,
  netWins: 0,
  ldw: 0,
  ldwReturned: 0,
  ldwStaked: 0,
  nearMiss: 0,
  anticipations: 0,
  bonuses: 0,
  bonusBuys: 0,
  bonusBuyCost: 0,
  bonusBuyReturn: 0,
  turboRounds: 0,
  autoplayRounds: 0,
  slamStops: 0,
  playedMs: 0,
});

export interface RoundContext {
  turbo: boolean;
  autoplay: boolean;
}

/** Suma una ronda al registro (muta y devuelve el mismo objeto). */
export function recordRound(
  log: TruthLog,
  c: CompiledGame,
  r: RoundResult,
  ctx: RoundContext,
): TruthLog {
  log.rounds++;
  log.staked += r.stake;
  log.won += r.totalWin;
  if (r.totalWin > 0) log.hits++;
  if (isNetWin(r)) log.netWins++;
  if (isLossDisguisedAsWin(r)) {
    log.ldw++;
    log.ldwReturned += r.totalWin;
    log.ldwStaked += r.stake;
  }
  if (isNearMiss(c, r)) log.nearMiss++;
  if (r.base) {
    const need = c.cfg.trigger.scatters;
    const reels = c.cfg.reels;
    if ([r.base, ...r.respins].some((s) => anticipationReels(s.scatters, reels, need).length > 0))
      log.anticipations++;
  }
  if (r.bonus) {
    log.bonuses++;
    if (r.bonus.bought) {
      log.bonusBuys++;
      log.bonusBuyCost += r.stake;
      log.bonusBuyReturn += r.totalWin;
    }
  }
  if (ctx.turbo) log.turboRounds++;
  if (ctx.autoplay) log.autoplayRounds++;
  return log;
}

const KEYS = Object.keys(emptyTruthLog()) as (keyof TruthLog)[];

/** Valida un registro leído de almacenamiento; devuelve null si no es válido. */
export function parseTruthLog(raw: unknown): TruthLog | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const src = raw as Record<string, unknown>;
  const out = emptyTruthLog();
  for (const k of KEYS) {
    const v = src[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
    out[k] = v;
  }
  if (out.ldw > out.hits || out.hits > out.rounds || out.netWins > out.hits) return null;
  return out;
}
