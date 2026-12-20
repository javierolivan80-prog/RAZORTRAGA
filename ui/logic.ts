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

/**
 * Celebración «como una tragaperras real» (modo realista): se mide contra la APUESTA BASE, no contra el
 * coste, y cualquier premio > 0 suena y brilla, aunque sea menor que lo apostado (pérdida disfrazada)
 * o menor que el precio de un bonus comprado. La capa de transparencia lo cuenta y lo explica.
 */
export function realisticTier(winMc: number, betMc: number, capped: boolean): Celebration {
  if (capped) return 'max';
  if (winMc <= 0 || betMc <= 0) return 'none';
  const x = winMc / betMc;
  if (x >= 1000) return 'max';
  if (x >= 100) return 'mega';
  if (x >= 20) return 'big';
  if (x >= 5) return 'nice';
  return 'win';
}

/** Mensaje «de tragaperras real»: solo el importe, sin decir si fue pérdida neta. */
export function realisticMessage(winMc: number): string {
  return winMc > 0 ? `¡GANAS ${formatCredits(winMc)}!` : 'Sin premio esta vez.';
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

/** Intervalo por defecto del aviso de realidad (configurable en el menú). */
export const REMINDER_INTERVAL_MS = 15 * 60 * 1000;
/** Opciones del aviso de realidad, en minutos. */
export const REMINDER_CHOICES = [5, 10, 15, 30, 60] as const;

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

// ---------------------------------------------------------------------------- «Ver la verdad»

/** Lo mínimo del registro de la verdad que necesita el informe (ver engine/insight.ts). */
export interface TruthInput {
  rounds: number;
  staked: number;
  won: number;
  hits: number;
  netWins: number;
  ldw: number;
  ldwReturned: number;
  ldwStaked: number;
  nearMiss: number;
  anticipations: number;
  bonuses: number;
  bonusBuys: number;
  bonusBuyCost: number;
  bonusBuyReturn: number;
  turboRounds: number;
  autoplayRounds: number;
  slamStops: number;
}

export interface Trick {
  id: string;
  title: string;
  count: number;
  explain: string;
}

export interface TruthReport {
  rounds: number;
  playedMs: number;
  /** € apostados (1 crédito ficticio = 1 €). */
  stakedEur: number;
  wonEur: number;
  /** € de pérdida neta (negativo = ganancia). */
  lossEur: number;
  /** Pérdida esperada a largo plazo con lo apostado: apostado × (1 − RTP). */
  expectedLossEur: number;
  hitRate: number;
  netWinRate: number;
  spinsPerHour: number;
  betEur: number;
  /** Pérdida esperada en una hora a tu ritmo y con tu apuesta. */
  lossPerHourEur: number;
  /** Pérdida esperada jugando 1 h al día durante un año. */
  lossPerYearEur: number;
  tricks: Trick[];
}

/** 1 crédito ficticio = 1 000 mc = 1 € a efectos del informe. */
export const mcToEur = (mc: number): number => mc / 1000;

/** Ritmo de una sesión real si aún no hay datos (≈ 2,5 s por tirada, mínimo legal en el Reino Unido). */
export const DEFAULT_SPINS_PER_HOUR = 1440;

export function truthReport(
  log: TruthInput,
  playedMs: number,
  betMc: number,
  rtp: number,
): TruthReport {
  const hours = playedMs / 3_600_000;
  const measured = hours > 0 && log.rounds >= 10 ? log.rounds / hours : 0;
  const spinsPerHour = Math.round(measured > 0 ? Math.min(measured, 6000) : DEFAULT_SPINS_PER_HOUR);
  const house = Math.max(0, 1 - rtp);
  const betEur = mcToEur(betMc);
  const lossPerHourEur = spinsPerHour * betEur * house;
  const eur = (n: number): string => `${n.toFixed(2).replace('.', ',')} €`;
  const tricks: Trick[] = [
    {
      id: 'decidido',
      title: 'El resultado ya estaba decidido',
      count: log.rounds,
      explain:
        'En cada tirada el generador aleatorio fija el resultado ANTES de que giren los rodillos. El giro, el suspense de las «?» y los volteos son teatro: nada de lo que hagas o veas cambia el premio.',
    },
  ];
  const push = (t: Trick): void => {
    if (t.count > 0) tricks.push(t);
  };
  push({
    id: 'ldw',
    title: 'Pérdidas disfrazadas de victoria',
    count: log.ldw,
    explain: `Sonó y brilló como un premio, pero devolvió menos (o lo mismo) de lo apostado. En esas rondas apostaste ${eur(mcToEur(log.ldwStaked))} y recuperaste ${eur(mcToEur(log.ldwReturned))}: perdiste ${eur(mcToEur(log.ldwStaked - log.ldwReturned))} mientras el juego lo celebraba.`,
  });
  push({
    id: 'near',
    title: 'Casi-premios',
    count: log.nearMiss,
    explain:
      'Viste 2 balizas y faltó una para el bonus. «Casi» no significa que estés cerca: cada tirada es independiente y la probabilidad de la siguiente es la misma de siempre (≈ 1 de cada 180).',
  });
  push({
    id: 'anticip',
    title: 'Anticipación de rodillos',
    count: log.anticipations,
    explain:
      'Con 2 balizas a la vista, los rodillos siguientes giraron más despacio con luz y sonido de tensión. El resultado ya estaba fijado: la espera solo sirve para engancharte.',
  });
  push({
    id: 'turbo',
    title: 'Turbo',
    count: log.turboRounds,
    explain:
      'El turbo acorta las animaciones: más tiradas por hora significa perder más rápido. Por eso el Reino Unido lo prohibió en 2021.',
  });
  push({
    id: 'auto',
    title: 'Autoplay',
    count: log.autoplayRounds,
    explain:
      'Las tiradas automáticas te quitan la decisión de cada apuesta y hacen perder la noción del gasto. También está prohibido en el Reino Unido desde 2021.',
  });
  push({
    id: 'slam',
    title: 'Parar los rodillos',
    count: log.slamStops,
    explain:
      'Pulsar para parar da sensación de control, pero el resultado ya existía: solo acelera el juego.',
  });
  push({
    id: 'buy',
    title: 'Compra de bonus',
    count: log.bonusBuys,
    explain: `Pagaste ${eur(mcToEur(log.bonusBuyCost))} por ${log.bonusBuys} bonus y te devolvieron ${eur(mcToEur(log.bonusBuyReturn))}. De media un bonus comprado devuelve menos de lo que cuesta (≈ 96 %), aunque la animación lo celebre.`,
  });
  return {
    rounds: log.rounds,
    playedMs,
    stakedEur: mcToEur(log.staked),
    wonEur: mcToEur(log.won),
    lossEur: mcToEur(log.staked - log.won),
    expectedLossEur: mcToEur(log.staked) * house,
    hitRate: log.rounds ? log.hits / log.rounds : 0,
    netWinRate: log.rounds ? log.netWins / log.rounds : 0,
    spinsPerHour,
    betEur,
    lossPerHourEur,
    lossPerYearEur: lossPerHourEur * 365,
    tricks,
  };
}
