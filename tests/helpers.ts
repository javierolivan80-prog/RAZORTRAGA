import { GAME_CONFIG } from '../config/game.ts';
import { compileGame, type CompiledGame, type GameConfig, type SymbolId } from '../engine/index.ts';

export const GAME: CompiledGame = compileGame(GAME_CONFIG);

/** Rejilla 5×5 rellena de un símbolo, con sobrescrituras { 'r,f': id }. Formato [rodillo][fila]. */
export function gridOf(fill: SymbolId, overrides: Record<string, SymbolId> = {}): SymbolId[][] {
  const g: SymbolId[][] = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => fill));
  for (const [k, v] of Object.entries(overrides)) {
    const [r, f] = k.split(',').map(Number) as [number, number];
    const col = g[r];
    if (col) col[f] = v;
  }
  return g;
}

/** Coloca símbolos a lo largo de una línea (rodillos 0..n-1). */
export function onLine(
  line: readonly number[],
  symbols: SymbolId[],
  fill: SymbolId = 'dust',
): SymbolId[][] {
  const o: Record<string, SymbolId> = {};
  symbols.forEach((s, r) => (o[`${r},${line[r] ?? 0}`] = s));
  return gridOf(fill, o);
}

export function withConfig(patch: Partial<GameConfig>): CompiledGame {
  return compileGame({ ...GAME_CONFIG, ...patch });
}
