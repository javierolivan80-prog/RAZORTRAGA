export * from './types.ts';
export * from './rng.ts';
export { compileGame, validateConfig, makeWeightTable, pickWeighted } from './compile.ts';
export type { CompiledGame, WeightTable } from './compile.ts';
export { evaluateLines, toFlatGrid, fromFlatGrid } from './evaluate.ts';
export {
  playRound,
  stakeFor,
  spinReels,
  resolveStage,
  advanceStacks,
  stackRows,
  triggeredBonus,
} from './round.ts';
export { GameSession, InsufficientFundsError } from './session.ts';
export type { SessionStats, SessionSnapshot } from './session.ts';
export { buildStrips, buildStrip } from './strips.ts';
export type { StripSpec, ReelSpec, Strips } from './strips.ts';
export * from './stats.ts';
export {
  isLossDisguisedAsWin,
  isNetWin,
  isNearMiss,
  scatterCount,
  anticipationReels,
  emptyTruthLog,
  recordRound,
  parseTruthLog,
} from './insight.ts';
export type { TruthLog, RoundContext } from './insight.ts';
