/**
 * Configuración completa de Nebula Rift. Cambiar el juego = cambiar este directorio.
 * Todo valor marcado ASUMIDO no es público en el juego de referencia (ver docs/SPEC.md §3).
 */
import type { GameConfig, Weighted } from '../engine/types.ts';
import { PAYLINES } from './paylines.ts';
import { SYMBOLS } from './symbols.ts';
import STRIPS from './strips.generated.json' with { type: 'json' };

const w = <T>(value: T, weight: number): Weighted<T> => ({ value, weight });

/** Pagos en centésimas de apuesta total (100 = 1x) por línea. ASUMIDO (A4), salvo comodín×5 = 10x (C6). */
const PAYTABLE: GameConfig['paytable'] = {
  void: { 3: 100, 4: 300, 5: 1000 },
  planet: { 3: 80, 4: 250, 5: 800 },
  moon: { 3: 60, 4: 200, 5: 600 },
  rocket: { 3: 50, 4: 150, 5: 400 },
  star: { 3: 40, 4: 100, 5: 300 },
  shard: { 3: 20, 4: 50, 5: 100 },
  gear: { 3: 20, 4: 50, 5: 100 },
  antenna: { 3: 10, 4: 30, 5: 80 },
  capsule: { 3: 10, 4: 30, 5: 80 },
};

/** Revelado del misterio en juego base. ASUMIDO (A10). */
const BASE_REVEAL: Weighted<string>[] = [
  w('capsule', 14),
  w('antenna', 14),
  w('gear', 12),
  w('shard', 12),
  w('star', 9),
  w('rocket', 7),
  w('moon', 5),
  w('planet', 4),
  w('void', 3),
  w('comet', 1),
];

const FS_REVEAL: Weighted<string>[] = [
  w('capsule', 280),
  w('antenna', 280),
  w('gear', 240),
  w('shard', 240),
  w('star', 180),
  w('rocket', 140),
  w('moon', 100),
  w('planet', 80),
  w('void', 20),
  w('comet', 66),
];

/** Revelado en Super Free Spins (más cometas). ASUMIDO (A10). */
const SFS_REVEAL: Weighted<string>[] = [
  w('capsule', 280),
  w('antenna', 280),
  w('gear', 240),
  w('shard', 240),
  w('star', 180),
  w('rocket', 140),
  w('moon', 100),
  w('planet', 80),
  w('void', 20),
  w('comet', 98),
];

/**
 * Valores de la moneda estelar en cx (100 = x1 la apuesta). ASUMIDO (A8): escalera x1-x2-x3-x4-x5-x10-x20
 * con colas raras x50 / x100.
 */
const COIN_VALUES: Weighted<number>[] = [
  w(100, 400),
  w(200, 260),
  w(300, 150),
  w(400, 90),
  w(500, 70),
  w(1000, 30),
  w(2000, 12),
  w(5000, 3),
  w(10000, 1),
];

/** Valores del Núcleo multiplicador. ASUMIDO (A20). */
const MULTI_VALUES: Weighted<number>[] = [w(2, 50), w(3, 28), w(5, 15), w(10, 7)];

export const GAME_CONFIG: GameConfig = {
  id: 'nebula-rift',
  name: 'Nebula Rift',
  version: '0.3.0',
  reels: 5,
  rows: 5,
  symbols: SYMBOLS,
  paytable: PAYTABLE,
  minRun: 3,
  paylines: PAYLINES,
  reelSets: STRIPS,
  baseReveal: BASE_REVEAL,
  baseInstantPrizes: COIN_VALUES,
  collect: { multiValues: MULTI_VALUES, maxRespins: 10 },
  trigger: { scatters: 3, superScatters: 1 },
  bonus: {
    FS: {
      startMultiplier: 2,
      multiplierStep: 2,
      initialStacks: [
        { reel: 1, length: 5 },
        { reel: 3, length: 5 },
      ],
      retriggerExtend: 3,
      reelSet: 'fs',
      reveal: FS_REVEAL,
      instantPrizes: COIN_VALUES,
      autoCollect: true,
      maxSpins: 500,
    },
    SFS: {
      startMultiplier: 10,
      multiplierStep: 2,
      initialStacks: [
        { reel: 1, length: 5 },
        { reel: 3, length: 5 },
      ],
      retriggerExtend: 3,
      reelSet: 'sfs',
      reveal: SFS_REVEAL,
      instantPrizes: COIN_VALUES,
      autoCollect: true,
      maxSpins: 500,
    },
  },
  bet: {
    levels: [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000],
    defaultLevel: 3,
    boostCostPercent: 120,
    startingBalance: 10_000,
    topUpAmount: 10_000,
  },
  buyCost: { FS: 100, SFS: 250 },
  maxWinX: 10_000,
  assumptions: [
    { key: 'A1', text: 'Tiras de rodillos originales generadas por pesos (config/reels.spec.ts)' },
    { key: 'A2', text: 'Pesos de símbolos calibrados por simulación hacia RTP 96,27 %' },
    { key: 'A3', text: 'Forma de las 50 líneas: patrones originales' },
    { key: 'A4', text: 'Tabla de pagos (salvo 5 comodines = 10x)' },
    { key: 'A5', text: '4 símbolos altos + 4 bajos' },
    { key: 'A6', text: 'Apuesta 0,10–100 créditos; saldo inicial 1 000' },
    { key: 'A8', text: 'Monedas: x1, x2, x3, x4, x5, x10, x20 (raras x50, x100) × apuesta' },
    { key: 'A9', text: 'Bloqueador sin pago (polvo cósmico) en las tiras' },
    { key: 'A10', text: 'Probabilidades del revelado del misterio' },
    { key: 'A11', text: 'Misterio en juego base sin desplazamiento' },
    { key: 'A12', text: 'Multiplicador FS x2 +2/nudge; SFS x10 +2/nudge' },
    { key: 'A13', text: 'Fin de FS sin misterios; cada dispersor en FS alarga +3 la pila' },
    { key: 'A14', text: 'Peso del super dispersor (solo rodillo 3)' },
    { key: 'A15', text: 'El dispersor no paga por sí mismo' },
    { key: 'A16', text: 'Se pagan todas las líneas; la mayor combinación por línea' },
    { key: 'A20', text: 'Multi x2/x3/x5/x10 (se suman si hay varios) solo sobre monedas' },
    {
      key: 'A21',
      text: 'Juego base: las monedas solo pagan con un Colector, que concede un respin (máx. 10)',
    },
    { key: 'A22', text: 'Free Spins: las monedas se cobran solas en cada tirada (sin Colector)' },
    { key: 'X7', text: 'Apuesta Boost ×1,2 (dato PARCIAL, 1 fuente)' },
  ],
};

/**
 * Objetivos de diseño que el simulador verifica (`npm run sim -- --verify`).
 * RTP: objetivo del brief (96,27 % ± 0,5 pp). Frecuencias: las calibradas en docs/CALIBRATION.md §0.
 */
export const DESIGN_TARGETS = {
  rtp: 0.9627,
  rtpTolerance: 0.005,
  fsPerRound: 1 / 180,
  sfsPerRound: 1 / 1543,
  /** Tolerancia relativa de las frecuencias de bonus. */
  fsRelTolerance: 0.05,
  sfsRelTolerance: 0.15,
} as const;
