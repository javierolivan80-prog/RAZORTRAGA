import type { SymbolDef } from '../engine/types.ts';

/**
 * Símbolos de Nebula Rift. Nombres e iconografía 100 % originales (temática espacial).
 * Estructura (4 altos + 4 bajos + especiales) ASUMIDA — ver docs/SPEC.md A5.
 */
export const SYMBOLS = [
  // Altos
  { id: 'planet', kind: 'pay', name: 'Planeta anillado' },
  { id: 'moon', kind: 'pay', name: 'Luna creciente' },
  { id: 'rocket', kind: 'pay', name: 'Cohete' },
  { id: 'star', kind: 'pay', name: 'Estrella pulsar' },
  // Bajos
  { id: 'shard', kind: 'pay', name: 'Cristal' },
  { id: 'gear', kind: 'pay', name: 'Engranaje' },
  { id: 'antenna', kind: 'pay', name: 'Antena' },
  { id: 'capsule', kind: 'pay', name: 'Cápsula' },
  // Especiales
  { id: 'void', kind: 'wild', name: 'Agujero negro (comodín)' },
  { id: 'nebula', kind: 'mystery', name: 'Nebulosa (misterio)' },
  { id: 'comet', kind: 'instant', name: 'Moneda estelar (valor × apuesta)' },
  { id: 'collector', kind: 'collector', name: 'Colector orbital (recoge monedas + respin)' },
  { id: 'multi', kind: 'multi', name: 'Núcleo multiplicador (x2–x10 a las monedas)' },
  { id: 'beacon', kind: 'scatter', name: 'Baliza (dispersor)' },
  { id: 'beaconPrime', kind: 'superScatter', name: 'Baliza prima (super dispersor)' },
  { id: 'dust', kind: 'blank', name: 'Polvo cósmico (bloqueador)' },
] as const satisfies readonly SymbolDef[];

export type NebulaSymbolId = (typeof SYMBOLS)[number]['id'];
