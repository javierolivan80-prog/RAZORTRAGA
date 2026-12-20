/**
 * Tipos del motor. Todo resultado es JSON-serializable.
 *
 * Unidades:
 *  - Importes en créditos se expresan en **milicréditos** (mc, enteros): 1 crédito = 1000 mc.
 *  - Pagos relativos a la apuesta se expresan en **centésimas de apuesta** (cx, enteros): 1x = 100 cx.
 *  - Conversión exacta: mc = cx × apuesta_mc / 100 (la apuesta es siempre múltiplo de 100 mc).
 */

export type SymbolId = string;

export type SymbolKind =
  | 'pay' // símbolo de pago normal
  | 'wild' // comodín: sustituye a los de pago
  | 'mystery' // misterio: revela un mismo símbolo en todas sus posiciones
  | 'instant' // moneda con valor (x apuesta); paga al ser recogida
  | 'collector' // colector: recoge todas las monedas visibles y concede un respin
  | 'multi' // multi: multiplica el valor de todas las monedas visibles
  | 'scatter' // dispersor: dispara Free Spins
  | 'superScatter' // super dispersor: convierte el disparo en Super Free Spins
  | 'blank'; // bloqueador sin pago

export interface SymbolDef {
  readonly id: SymbolId;
  readonly kind: SymbolKind;
  /** Nombre visible (original, temática Nebula Rift). */
  readonly name: string;
}

export interface Weighted<T> {
  readonly value: T;
  readonly weight: number;
}

export type BonusKind = 'FS' | 'SFS';
export type ReelSetKey = 'base' | 'boost' | 'fs' | 'sfs';

export interface BonusModeConfig {
  readonly startMultiplier: number;
  readonly multiplierStep: number;
  /** Pilas de misterio iniciales (rodillo 0-based, longitud en filas). */
  readonly initialStacks: readonly { readonly reel: number; readonly length: number }[];
  /** Filas que añade cada scatter visible durante el bonus. */
  readonly retriggerExtend: number;
  readonly reelSet: ReelSetKey;
  readonly reveal: readonly Weighted<SymbolId>[];
  /** Valores de moneda en cx (antes de multiplicadores). */
  readonly instantPrizes: readonly Weighted<number>[];
  /** true: en este modo las monedas se cobran solas al final de cada tirada (sin Colector). */
  readonly autoCollect: boolean;
  /** Límite de seguridad de tiradas (nunca debería alcanzarse). */
  readonly maxSpins: number;
}

export interface Assumption {
  readonly key: string;
  readonly text: string;
}

export interface GameConfig {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly reels: number;
  readonly rows: number;
  readonly symbols: readonly SymbolDef[];
  /** Pago en cx por nº de símbolos en línea (clave: 3,4,5). */
  readonly paytable: Readonly<Record<SymbolId, Readonly<Record<number, number>>>>;
  readonly minRun: number;
  /** Cada línea: fila (0 = arriba) por rodillo. */
  readonly paylines: readonly (readonly number[])[];
  readonly reelSets: Readonly<Record<ReelSetKey, readonly (readonly SymbolId[])[]>>;
  readonly baseReveal: readonly Weighted<SymbolId>[];
  readonly baseInstantPrizes: readonly Weighted<number>[];
  /** Colector, Multi y respins. */
  readonly collect: {
    /** Valores del símbolo Multi (x). */
    readonly multiValues: readonly Weighted<number>[];
    /** Respins máximos encadenados por ronda. */
    readonly maxRespins: number;
  };
  readonly trigger: {
    /** Scatters totales (normales + super) necesarios. */
    readonly scatters: number;
    /** Super scatters necesarios (además del total) para SFS. */
    readonly superScatters: number;
  };
  readonly bonus: Readonly<Record<BonusKind, BonusModeConfig>>;
  readonly bet: {
    /** Niveles de apuesta en mc (múltiplos de 100). */
    readonly levels: readonly number[];
    readonly defaultLevel: number;
    /** Coste de la apuesta Boost en % de la apuesta (120 = ×1,2). */
    readonly boostCostPercent: number;
    readonly startingBalance: number;
    /** Recarga de créditos ficticios (botón discreto del título), en mc. */
    readonly topUpAmount: number;
  };
  /** Coste de compra de bonus en múltiplos de la apuesta. */
  readonly buyCost: Readonly<Record<BonusKind, number>>;
  /** Premio máximo por ronda en múltiplos de la apuesta. */
  readonly maxWinX: number;
  readonly assumptions: readonly Assumption[];
}

// ---------------------------------------------------------------- resultados

export interface LineWin {
  /** Índice de línea (0-based). */
  readonly line: number;
  readonly symbol: SymbolId;
  readonly count: number;
  /** Posiciones [rodillo, fila] que forman el premio. */
  readonly positions: readonly (readonly [number, number])[];
  /** Pago base de la línea en cx (sin multiplicador). */
  readonly payCx: number;
}

/** Moneda visible en la rejilla. */
export interface InstantWin {
  readonly reel: number;
  readonly row: number;
  /** Valor de la moneda en cx (sin Multi ni multiplicador de bonus). */
  readonly prizeCx: number;
}

export interface MultiCell {
  readonly reel: number;
  readonly row: number;
  /** Factor del Multi (x2, x3, x5, x10…). */
  readonly value: number;
}

export interface CellPos {
  readonly reel: number;
  readonly row: number;
}

export interface MysteryStack {
  readonly reel: number;
  /** Fila superior (puede ser negativa = aún por encima de la rejilla). */
  readonly top: number;
  /** Fila inferior. */
  readonly bottom: number;
}

export interface StageResult {
  readonly reelSet: ReelSetKey;
  readonly stops: readonly number[];
  /** Rejilla tal como para el rodillo (antes de capas y revelado). [rodillo][fila] */
  readonly reelGrid: readonly (readonly SymbolId[])[];
  /** true donde hay misterio (de la tira o de una pila de bonus). */
  readonly mysteryMask: readonly (readonly boolean[])[];
  readonly reveal: SymbolId | null;
  /** Rejilla final evaluada. */
  readonly grid: readonly (readonly SymbolId[])[];
  readonly lineWins: readonly LineWin[];
  /** Monedas visibles (todas, se cobren o no). */
  readonly instantWins: readonly InstantWin[];
  readonly multis: readonly MultiCell[];
  readonly collectors: readonly CellPos[];
  /** Factor aplicado a las monedas: suma de los Multi visibles, o 1. */
  readonly coinMultiplier: number;
  /** Σ monedas × coinMultiplier en cx si se cobraron (Colector o autocobro); 0 si no. */
  readonly collectedCx: number;
  /** true si el Colector recogió alguna moneda y concede un respin. */
  readonly respinAwarded: boolean;
  readonly scatters: readonly {
    readonly reel: number;
    readonly row: number;
    readonly symbol: SymbolId;
  }[];
  readonly multiplier: number;
  /** Premio de la fase en cx, ya multiplicado (antes del tope). */
  readonly winCx: number;
}

export interface FreeSpinResult extends StageResult {
  readonly index: number;
  readonly stacksBefore: readonly MysteryStack[];
  readonly stacksAfter: readonly MysteryStack[];
  readonly retriggers: number;
  readonly multiplierAfter: number;
}

export interface BonusResult {
  readonly kind: BonusKind;
  readonly bought: boolean;
  readonly startMultiplier: number;
  readonly endMultiplier: number;
  readonly spins: readonly FreeSpinResult[];
  readonly winCx: number;
}

export type RoundMode = 'spin' | 'buyFS' | 'buySFS';

export interface RoundRequest {
  /** Apuesta base en mc. */
  readonly bet: number;
  readonly mode: RoundMode;
  readonly boost: boolean;
}

export interface RoundResult {
  readonly request: RoundRequest;
  /** Lo que se cobra en mc. */
  readonly stake: number;
  readonly base: StageResult | null;
  /** Respins gratis concedidos por el Colector (en orden). */
  readonly respins: readonly StageResult[];
  readonly bonus: BonusResult | null;
  /** Premio total en cx (tras tope). */
  readonly totalWinCx: number;
  /** Premio total en mc (tras tope). */
  readonly totalWin: number;
  readonly capped: boolean;
}
