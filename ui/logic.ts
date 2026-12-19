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
}

export interface AutoplayState {
  readonly remaining: number;
  readonly running: boolean;
  readonly stopReason: string | null;
}

export function startAutoplay(s: AutoplaySettings): AutoplayState {
  if (!Number.isInteger(s.spins) || s.spins < 1) throw new RangeError('Nº de giros inválido');
  return { remaining: s.spins, running: true, stopReason: null };
}

/** Estado tras completar una ronda de autoplay. */
export function afterAutoplayRound(
  st: AutoplayState,
  s: AutoplaySettings,
  round: { win: number; bonus: boolean; balance: number; nextStake: number },
): AutoplayState {
  const remaining = st.remaining - 1;
  const stop = (reason: string): AutoplayState => ({
    remaining,
    running: false,
    stopReason: reason,
  });
  if (s.stopOnBonus && round.bonus) return stop('Bonus conseguido');
  if (s.stopOnAnyWin && round.win > 0) return stop('Premio conseguido');
  if (s.stopBelowBalance > 0 && round.balance < s.stopBelowBalance)
    return stop('Saldo por debajo del límite');
  if (round.balance < round.nextStake) return stop('Saldo insuficiente');
  if (remaining <= 0) return stop('Giros completados');
  return { remaining, running: true, stopReason: null };
}

export function stopAutoplay(st: AutoplayState): AutoplayState {
  return { remaining: st.remaining, running: false, stopReason: 'Detenido por el jugador' };
}

/** Categoría de celebración según el premio en múltiplos de la apuesta. */
export function winTier(winX: number): 'none' | 'win' | 'big' | 'mega' | 'max' {
  if (winX <= 0) return 'none';
  if (winX >= 10000) return 'max';
  if (winX >= 100) return 'mega';
  if (winX >= 20) return 'big';
  return 'win';
}
