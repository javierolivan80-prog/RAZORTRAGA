/**
 * Especificación de tiras (pesos por rodillo). ASUMIDO: las tiras reales no son públicas (SPEC A1/A2).
 * Tras editar este archivo: `npm run gen:strips` regenera config/strips.generated.json.
 * Un test verifica que el JSON generado coincide con esta especificación.
 *
 * Notas de diseño:
 *  - El cometa dorado NO está en las tiras: solo aparece al revelarse un misterio (rareza controlada).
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

const base = (beacons: number, prime = 0, extraDust = 0): ReelSpec =>
  reel(
    {
      ...BASE_COMMON,
      dust: (BASE_COMMON.dust ?? 0) + extraDust,
      beacon: beacons,
      ...(prime ? { beaconPrime: prime } : {}),
    },
    BASE_STACKS,
  );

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

const fs = (beacons: number): ReelSpec =>
  reel({ ...FS_COMMON, ...(beacons ? { beacon: beacons } : {}) });

export const STRIP_SPEC: StripSpec = {
  seed: 20261219,
  mysteryId: 'nebula',
  scatterIds: ['beacon', 'beaconPrime'],
  minScatterGap: 5,
  reelSets: {
    base: [base(6), base(3), base(6, 1), base(3), base(6)],
    boost: [base(7, 0, 3), base(3, 0, 3), base(7, 1, 3), base(3, 0, 3), base(7, 0, 3)],
    fs: [fs(1), fs(0), fs(0), fs(0), fs(1)],
    sfs: [fs(1), fs(0), fs(0), fs(0), fs(1)],
  },
};
