/**
 * Evaluación de líneas de pago.
 *
 * Reglas (SPEC A16):
 *  - Izquierda → derecha desde el rodillo 1, mínimo `minRun` símbolos consecutivos.
 *  - El comodín sustituye a símbolos de pago (no a dispersor, cometa, misterio ni bloqueador).
 *  - Por línea se paga solo la combinación más alta: max(pago de comodines iniciales, pago del símbolo con comodines).
 *  - Se pagan todas las líneas ganadoras (las líneas que se solapan suman).
 */
import type { CompiledGame } from './compile.ts';
import type { LineWin, SymbolId } from './types.ts';

/** Rejilla aplanada: celda (rodillo r, fila f) en el índice r * rows + f. */
export type FlatGrid = Uint8Array;

export function evaluateLines(c: CompiledGame, grid: FlatGrid): LineWin[] {
  const { reels, rows, paylines, minRun } = c.cfg;
  const { kinds, pay, ids } = c;
  const wins: LineWin[] = [];
  for (let li = 0; li < paylines.length; li++) {
    const line = paylines[li] as readonly number[];
    const at = (r: number): number => grid[r * rows + (line[r] ?? 0)] ?? 0;

    let wildRun = 0;
    while (wildRun < reels && kinds[at(wildRun)] === 'wild') wildRun++;
    const wildSym = wildRun > 0 ? at(0) : -1;
    const wildPay = wildRun >= minRun ? (pay[wildSym]?.[wildRun] ?? 0) : 0;

    let symPay = 0;
    let symRun = 0;
    let target = -1;
    if (wildRun < reels) {
      target = at(wildRun);
      if (kinds[target] === 'pay') {
        symRun = wildRun;
        while (symRun < reels) {
          const s = at(symRun);
          if (s === target || kinds[s] === 'wild') symRun++;
          else break;
        }
        symPay = symRun >= minRun ? (pay[target]?.[symRun] ?? 0) : 0;
      }
    }

    let best: { sym: number; count: number; payCx: number } | null = null;
    if (symPay > 0 && symPay >= wildPay) best = { sym: target, count: symRun, payCx: symPay };
    else if (wildPay > 0) best = { sym: wildSym, count: wildRun, payCx: wildPay };
    if (best) {
      const positions: [number, number][] = [];
      for (let r = 0; r < best.count; r++) positions.push([r, line[r] ?? 0]);
      wins.push({
        line: li,
        symbol: ids[best.sym] ?? '?',
        count: best.count,
        positions,
        payCx: best.payCx,
      });
    }
  }
  return wins;
}

/** Utilidad para tests y depuración: rejilla [rodillo][fila] de ids → rejilla plana. */
export function toFlatGrid(c: CompiledGame, grid: readonly (readonly SymbolId[])[]): FlatGrid {
  const { reels, rows } = c.cfg;
  if (grid.length !== reels) throw new Error('toFlatGrid: nº de rodillos');
  const out = new Uint8Array(reels * rows);
  grid.forEach((col, r) => {
    if (col.length !== rows) throw new Error('toFlatGrid: nº de filas');
    col.forEach((id, f) => {
      const i = c.index.get(id);
      if (i === undefined) throw new Error(`toFlatGrid: símbolo ${id}`);
      out[r * rows + f] = i;
    });
  });
  return out;
}

export function fromFlatGrid(c: CompiledGame, grid: FlatGrid): SymbolId[][] {
  const { reels, rows } = c.cfg;
  const out: SymbolId[][] = [];
  for (let r = 0; r < reels; r++) {
    const col: SymbolId[] = [];
    for (let f = 0; f < rows; f++) col.push(c.ids[grid[r * rows + f] ?? 0] ?? '?');
    out.push(col);
  }
  return out;
}
