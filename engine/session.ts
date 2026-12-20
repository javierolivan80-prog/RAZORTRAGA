/**
 * Sesión de juego con créditos ficticios: saldo, cobro, abono y estadísticas.
 * Invariante: saldo = inicial + Σ recargas − Σ costes + Σ premios (desde el último reinicio).
 */
import type { CompiledGame } from './compile.ts';
import type { Rng } from './rng.ts';
import { playRound, stakeFor } from './round.ts';
import type { RoundRequest, RoundResult } from './types.ts';

export class InsufficientFundsError extends Error {
  constructor(
    readonly balance: number,
    readonly stake: number,
  ) {
    super(`Saldo insuficiente: ${balance} < ${stake}`);
    this.name = 'InsufficientFundsError';
  }
}

export interface SessionStats {
  rounds: number;
  totalStaked: number;
  totalWon: number;
  wins: number;
  bonuses: number;
  biggestWin: number;
  biggestWinX: number;
}

export interface SessionSnapshot {
  readonly balance: number;
  readonly initialBalance: number;
  readonly topUps: number;
  readonly stats: Readonly<SessionStats>;
}

const emptyStats = (): SessionStats => ({
  rounds: 0,
  totalStaked: 0,
  totalWon: 0,
  wins: 0,
  bonuses: 0,
  biggestWin: 0,
  biggestWinX: 0,
});

export class GameSession {
  private balanceMc: number;
  private topUpsMc = 0;
  private statsData: SessionStats = emptyStats();

  constructor(
    private readonly game: CompiledGame,
    private readonly rng: Rng,
    private readonly initialBalance: number = game.cfg.bet.startingBalance,
  ) {
    this.balanceMc = initialBalance;
  }

  get balance(): number {
    return this.balanceMc;
  }

  canAfford(req: RoundRequest): boolean {
    return this.balanceMc >= stakeFor(this.game, req);
  }

  play(req: RoundRequest): RoundResult {
    const stake = stakeFor(this.game, req);
    if (this.balanceMc < stake) throw new InsufficientFundsError(this.balanceMc, stake);
    const result = playRound(this.game, this.rng, req);
    this.balanceMc = this.balanceMc - result.stake + result.totalWin;
    const s = this.statsData;
    s.rounds++;
    s.totalStaked += result.stake;
    s.totalWon += result.totalWin;
    if (result.totalWin > 0) s.wins++;
    if (result.bonus) s.bonuses++;
    if (result.totalWin > s.biggestWin) s.biggestWin = result.totalWin;
    if (result.totalWinCx / 100 > s.biggestWinX) s.biggestWinX = result.totalWinCx / 100;
    return result;
  }

  /** Añade créditos ficticios (sin coste). */
  topUp(amount: number = this.game.cfg.bet.topUpAmount): void {
    if (!Number.isInteger(amount) || amount <= 0)
      throw new RangeError(`Recarga inválida: ${amount}`);
    this.balanceMc += amount;
    this.topUpsMc += amount;
  }

  /** Reinicia el saldo ficticio al valor inicial y borra estadísticas. */
  reset(): void {
    this.balanceMc = this.initialBalance;
    this.topUpsMc = 0;
    this.statsData = emptyStats();
  }

  /**
   * Restaura una sesión guardada (p. ej. tras recargar la página). Valida la invariante
   * saldo = inicial + recargas − apostado + ganado; si no cuadra, lanza RangeError.
   */
  static restore(game: CompiledGame, rng: Rng, snap: unknown): GameSession {
    const bad = (why: string): never => {
      throw new RangeError(`Sesión guardada inválida: ${why}`);
    };
    if (typeof snap !== 'object' || snap === null) return bad('no es un objeto');
    const o = snap as Record<string, unknown>;
    const int = (v: unknown, name: string): number =>
      typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : bad(name);
    const initial = int(o['initialBalance'], 'initialBalance');
    const balance = int(o['balance'], 'balance');
    const topUps = int(o['topUps'], 'topUps');
    const st = o['stats'];
    if (typeof st !== 'object' || st === null) return bad('stats');
    const so = st as Record<string, unknown>;
    const stats: SessionStats = {
      rounds: int(so['rounds'], 'rounds'),
      totalStaked: int(so['totalStaked'], 'totalStaked'),
      totalWon: int(so['totalWon'], 'totalWon'),
      wins: int(so['wins'], 'wins'),
      bonuses: int(so['bonuses'], 'bonuses'),
      biggestWin: int(so['biggestWin'], 'biggestWin'),
      biggestWinX:
        typeof so['biggestWinX'] === 'number' &&
        Number.isFinite(so['biggestWinX']) &&
        so['biggestWinX'] >= 0
          ? so['biggestWinX']
          : bad('biggestWinX'),
    };
    if (balance !== initial + topUps - stats.totalStaked + stats.totalWon)
      bad('el saldo no cuadra');
    if (stats.wins > stats.rounds || stats.bonuses > stats.rounds) bad('contadores incoherentes');
    const sess = new GameSession(game, rng, initial);
    sess.balanceMc = balance;
    sess.topUpsMc = topUps;
    sess.statsData = stats;
    return sess;
  }

  snapshot(): SessionSnapshot {
    return {
      balance: this.balanceMc,
      initialBalance: this.initialBalance,
      topUps: this.topUpsMc,
      stats: { ...this.statsData },
    };
  }
}
