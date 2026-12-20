/**
 * Especificación de tiras (pesos por rodillo). ASUMIDO: las tiras reales no son públicas (SPEC A1/A2).
 * Tras editar este archivo: `npm run gen:strips` regenera config/strips.generated.json.
 * Un test verifica que el JSON generado coincide con esta especificación.
 *
 * Notas de diseño:
 *  - Monedas estelares en los rodillos 1-4 (y por revelado de misterio); Colector solo en el rodillo 5;
 *    Núcleo multiplicador (Multi) en los rodillos 2-4. En Free Spins las monedas llegan por revelado y el
 *    Multi aparece en los rodillos 1 y 5.
 *  - Juego base: dispersores más densos en rodillos 1, 3 y 5; la Baliza prima solo en el rodillo 3.
 *  - Free Spins: dispersores (retrigger) solo en rodillos 1 y 5 (2 y 4 empiezan tapados).
 */
import type { ReelSpec, StripSpec } from '../engine/strips.ts';

type Counts = Record<string, number>;

const reel = (counts: Counts, mysteryStacks: number[] = []): ReelSpec => ({
  counts,
  mysteryStacks,
});

// ---------------------------------------------------------------- juego base
const BASE_COMMON: Counts = {
  dust: 78,
  shard: 30,
  gear: 30,
  antenna: 30,
  capsule: 30,
  planet: 6,
  moon: 9,
  rocket: 12,
  star: 15,
  void: 3,
};

const BASE_STACKS = [3, 4, 3, 4, 3, 4];

/** Monedas / Colector / Multi por rodillo del juego base. ASUMIDO (A18). */
export const BASE_COINS = 5;
export const BASE_COLLECTORS = 5;
export const BASE_MULTIS = 1;
export const FS_MULTIS = 1;

interface Extras {
  coins?: number;
  collectors?: number;
  multis?: number;
}

const base = (beacons: number, prime = 0, extraDust = 0, ex: Extras = {}): ReelSpec =>
  reel(
    {
      ...BASE_COMMON,
      dust: (BASE_COMMON.dust ?? 0) + extraDust,
      beacon: beacons,
      ...(prime ? { beaconPrime: prime } : {}),
      ...(ex.coins ? { comet: ex.coins } : {}),
      ...(ex.collectors ? { collector: ex.collectors } : {}),
      ...(ex.multis ? { multi: ex.multis } : {}),
    },
    BASE_STACKS,
  );

const R1: Extras = { coins: BASE_COINS };
const RM: Extras = { coins: BASE_COINS, multis: BASE_MULTIS };
const R5: Extras = { collectors: BASE_COLLECTORS };

// ---------------------------------------------------------------- Free Spins
const FS_COMMON: Counts = {
  dust: 5,
  shard: 8,
  gear: 8,
  antenna: 8,
  capsule: 8,
  planet: 2,
  moon: 3,
  rocket: 4,
  star: 5,
  void: 1,
};

const fs = (beacons: number, multis = 0): ReelSpec =>
  reel({
    ...FS_COMMON,
    ...(beacons ? { beacon: beacons } : {}),
    ...(multis ? { multi: multis } : {}),
  });

export const STRIP_SPEC: StripSpec = {
  seed: 20261219,
  mysteryId: 'nebula',
  scatterIds: ['beacon', 'beaconPrime'],
  minScatterGap: 5,
  reelSets: {
    base: [
      base(6, 0, 0, R1),
      base(3, 0, 0, RM),
      base(6, 1, 0, RM),
      base(3, 0, 0, RM),
      base(6, 0, 0, R5),
    ],
    boost: [
      base(7, 0, 3, R1),
      base(3, 0, 3, RM),
      base(7, 1, 3, RM),
      base(3, 0, 3, RM),
      base(7, 0, 3, R5),
    ],
    fs: [fs(1, FS_MULTIS), fs(0), fs(0), fs(0), fs(1, FS_MULTIS)],
    sfs: [fs(1, FS_MULTIS), fs(0), fs(0), fs(0), fs(1, FS_MULTIS)],
  },
};
