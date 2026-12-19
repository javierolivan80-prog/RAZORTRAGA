/**
 * Construcción determinista de tiras de rodillos a partir de una especificación de pesos.
 * Función pura: misma spec ⇒ mismas tiras. La salida se congela en config/strips.generated.json.
 */
import { Xoshiro128ss, randInt, type Rng } from './rng.ts';
import type { ReelSetKey, SymbolId } from './types.ts';

export interface ReelSpec {
  /** Nº de apariciones de cada símbolo (sin contar las pilas de misterio). */
  readonly counts: Readonly<Record<SymbolId, number>>;
  /** Tamaños de las pilas de misterio contiguas. */
  readonly mysteryStacks: readonly number[];
}

export interface StripSpec {
  readonly seed: number;
  readonly mysteryId: SymbolId;
  /** Ids que cuentan como dispersor (normal o super). */
  readonly scatterIds: readonly SymbolId[];
  /** Distancia circular mínima entre dos dispersores de una misma tira. */
  readonly minScatterGap: number;
  readonly reelSets: Readonly<Record<ReelSetKey, readonly ReelSpec[]>>;
}

export type Strips = Readonly<Record<ReelSetKey, readonly (readonly SymbolId[])[]>>;

const SET_SALT: Readonly<Record<ReelSetKey, number>> = { base: 1, boost: 2, fs: 3, sfs: 4 };

function shuffle(arr: SymbolId[], rng: Rng): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = arr[i] as SymbolId;
    arr[i] = arr[j] as SymbolId;
    arr[j] = tmp;
  }
}

function circDist(a: number, b: number, n: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, n - d);
}

export function buildStrip(spec: StripSpec, reel: ReelSpec, rng: Rng): SymbolId[] {
  const singles: SymbolId[] = [];
  for (const [id, count] of Object.entries(reel.counts)) {
    if (!Number.isInteger(count) || count < 0) throw new Error(`Conteo inválido para ${id}`);
    for (let i = 0; i < count; i++) singles.push(id);
  }
  shuffle(singles, rng);

  // Insertar pilas de misterio como bloques; se marcan para no moverlas después.
  const strip: { id: SymbolId; locked: boolean }[] = singles.map((id) => ({ id, locked: false }));
  for (const size of reel.mysteryStacks) {
    let pos = randInt(rng, strip.length + 1);
    // Evitar insertar dentro de otra pila.
    while (pos > 0 && pos < strip.length && strip[pos - 1]?.locked && strip[pos]?.locked) {
      pos = randInt(rng, strip.length + 1);
    }
    const block = Array.from({ length: size }, () => ({ id: spec.mysteryId, locked: true }));
    strip.splice(pos, 0, ...block);
  }

  // Separar dispersores.
  const n = strip.length;
  const isScatter = (i: number): boolean => spec.scatterIds.includes(strip[i]?.id ?? '');
  const scatterCount = strip.filter((_, i) => isScatter(i)).length;
  if (scatterCount * spec.minScatterGap > n) {
    throw new Error(
      `Tira demasiado corta para ${scatterCount} dispersores con hueco ${spec.minScatterGap}`,
    );
  }
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const pos = strip.map((_, i) => i).filter(isScatter);
    let bad = -1;
    for (let a = 0; a < pos.length && bad < 0; a++) {
      for (let b = a + 1; b < pos.length; b++) {
        if (circDist(pos[a] ?? 0, pos[b] ?? 0, n) < spec.minScatterGap) {
          bad = pos[b] ?? 0;
          break;
        }
      }
    }
    if (bad < 0) return strip.map((c) => c.id);
    const j = randInt(rng, n);
    const target = strip[j];
    const source = strip[bad];
    if (target && source && !target.locked && !isScatter(j)) {
      strip[j] = source;
      strip[bad] = target;
    }
  }
  throw new Error('No se pudo separar los dispersores');
}

export function buildStrips(spec: StripSpec): Strips {
  const out: Partial<Record<ReelSetKey, SymbolId[][]>> = {};
  for (const key of Object.keys(spec.reelSets) as ReelSetKey[]) {
    out[key] = spec.reelSets[key].map((reel, r) =>
      buildStrip(
        spec,
        reel,
        new Xoshiro128ss((spec.seed ^ (SET_SALT[key] * 7919 + r * 104729)) >>> 0),
      ),
    );
  }
  return out as Strips;
}
