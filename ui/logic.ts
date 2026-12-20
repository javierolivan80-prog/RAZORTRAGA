/**
 * Lógica de presentación pura (sin DOM): formato de importes, apuesta y autoplay.
 * La UI nunca decide premios: solo formatea y secuencia lo que devuelve el motor.
 */

/** mc (milicréditos) → texto "1.234,50" (formato español, independiente del navegador). */
export function formatCredits(mc: number): string {
  const cents = Math.round(mc / 10);
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(cents);
  const int = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${int},${String(abs % 100).padStart(2, '0')}`;
}

/** Siguiente nivel de apuesta, acotado a los límites. */
export function stepBet(levels: readonly number[], index: number, delta: -1 | 1): number {
  return Math.min(levels.length - 1, Math.max(0, index + delta));
}

export interface AutoplaySettings {
  /** Nº de giros (≥ 1). */
  spins: number;
  stopOnAnyWin: boolean;
  stopOnBonus: boolean;
  /** Parar si el saldo cae por debajo de este valor (mc). 0 = desactivado. */
  stopBelowBalance: number;
  /** Parar si la pérdida neta de la serie alcanza este valor (mc). 0 = desactivado. */
  lossLimit?: number;
  /** Parar si un solo premio alcanza este valor (mc). 0 = desactivado. */
  singleWinLimit?: number;
}

export interface AutoplayState {
  readonly remaining: number;
  readonly running: boolean;
  readonly stopReason: string | null;
  /** Resultado neto de la serie (premios − costes), en mc. */
  readonly net?: number;
}

export function startAutoplay(s: AutoplaySettings): AutoplayState {
  if (!Number.isInteger(s.spins) || s.spins < 1) throw new RangeError('Nº de giros inválido');
  return { remaining: s.spins, running: true, stopReason: null, net: 0 };
}

/** Estado tras completar una ronda de autoplay. */
export function afterAutoplayRound(
  st: AutoplayState,
  s: AutoplaySettings,
  round: { win: number; bonus: boolean; balance: number; nextStake: number; stake?: number },
): AutoplayState {
  const remaining = st.remaining - 1;
  const net = (st.net ?? 0) + round.win - (round.stake ?? 0);
  const stop = (reason: string): AutoplayState => ({
    remaining,
    running: false,
    stopReason: reason,
    net,
  });
  if (s.stopOnBonus && round.bonus) return stop('Bonus conseguido');
  if (s.stopOnAnyWin && round.win > 0) return stop('Premio conseguido');
  if ((s.singleWinLimit ?? 0) > 0 && round.win >= (s.singleWinLimit ?? 0))
    return stop('Límite de premio único alcanzado');
  if ((s.lossLimit ?? 0) > 0 && -net >= (s.lossLimit ?? 0))
    return stop('Límite de pérdida alcanzado');
  if (s.stopBelowBalance > 0 && round.balance < s.stopBelowBalance)
    return stop('Saldo por debajo del límite');
  if (round.balance < round.nextStake) return stop('Saldo insuficiente');
  if (remaining <= 0) return stop('Giros completados');
  return { remaining, running: true, stopReason: null, net };
}

export function stopAutoplay(st: AutoplayState): AutoplayState {
  return {
    remaining: st.remaining,
    running: false,
    stopReason: 'Detenido por el jugador',
    net: st.net ?? 0,
  };
}

/** Categoría de celebración según el premio en múltiplos de la apuesta. */
export function winTier(winX: number): 'none' | 'win' | 'big' | 'mega' | 'max' {
  if (winX <= 0) return 'none';
  if (winX >= 10000) return 'max';
  if (winX >= 100) return 'mega';
  if (winX >= 20) return 'big';
  return 'win';
}

export type Celebration = 'none' | 'win' | 'nice' | 'big' | 'mega' | 'max';

const RANK: Readonly<Record<Celebration, number>> = {
  none: 0,
  win: 1,
  nice: 2,
  big: 3,
  mega: 4,
  max: 5,
};
export const celebrationRank = (c: Celebration): number => RANK[c];

/**
 * Nivel de celebración según el premio RELATIVO AL COSTE de la ronda (no a la apuesta base).
 * Diseño honesto: un premio igual o inferior a lo apostado NO se celebra (evita "pérdidas disfrazadas de premio").
 */
export function celebrationTier(winMc: number, stakeMc: number, capped: boolean): Celebration {
  if (capped) return 'max';
  if (stakeMc <= 0 || winMc <= stakeMc) return 'none';
  const x = winMc / stakeMc;
  if (x >= 1000) return 'max';
  if (x >= 100) return 'mega';
  if (x >= 20) return 'big';
  if (x >= 5) return 'nice';
  return 'win';
}

/** Duración del conteo animado del premio (ms). */
export function countUpMs(tier: Celebration): number {
  return { none: 0, win: 700, nice: 1400, big: 2400, mega: 3600, max: 5000 }[tier];
}

/** Mensaje de resultado veraz: siempre indica el resultado neto frente al coste. */
export function resultMessage(winMc: number, stakeMc: number): string {
  if (winMc <= 0) return 'Sin premio esta vez.';
  if (winMc < stakeMc) {
    return `Recuperas ${formatCredits(winMc)} de ${formatCredits(stakeMc)} apostados (pérdida neta ${formatCredits(stakeMc - winMc)}).`;
  }
  if (winMc === stakeMc) return 'Recuperas exactamente lo apostado.';
  return `Premio: ${formatCredits(winMc)} (ganancia neta ${formatCredits(winMc - stakeMc)}).`;
}

export const REMINDER_INTERVAL_MS = 30 * 60 * 1000;

/** ¿Toca mostrar el recordatorio de tiempo y resultado de la sesión? */
export function reminderDue(
  elapsedMs: number,
  shownCount: number,
  intervalMs = REMINDER_INTERVAL_MS,
): boolean {
  return elapsedMs >= (shownCount + 1) * intervalMs;
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
