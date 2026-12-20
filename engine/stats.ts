/**
 * Acumulador de estadísticas de simulación (puro, combinable entre hilos).
 * Todo en múltiplos de la apuesta base (x) para que sea independiente de la apuesta.
 */
import type { CompiledGame } from './compile.ts';
import { isLossDisguisedAsWin, isNearMiss, isNetWin } from './insight.ts';
import type { RoundResult } from './types.ts';

export const BUCKETS = [0, 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10000] as const;

export interface SimStats {
  rounds: number;
  /** Σ coste en cx. */
  stakeCx: number;
  /** Σ premio en cx. */
  winCx: number;
  /** Σ premio² en x² (para la varianza). */
  winSqX: number;
  hits: number;
  /** Rondas con premio ≤ coste (pérdida disfrazada de victoria). */
  ldw: number;
  /** Rondas con premio > coste. */
  netWins: number;
  /** Rondas con `scatters − 1` dispersores y sin bonus. */
  nearMiss: number;
  baseLineCx: number;
  baseInstantCx: number;
  /** Σ respins del Colector. */
  respins: number;
  fsCount: number;
  sfsCount: number;
  fsWinCx: number;
  sfsWinCx: number;
  bonusSpins: number;
  maxWinX: number;
  maxWinRound: number;
  capped: number;
  /** Conteo de rondas por tramo [BUCKETS[i], BUCKETS[i+1]) en x; el último = tope. Índice 0 = sin premio. */
  buckets: number[];
  /** Contribución al RTP por tramo (cx). */
  bucketWinCx: number[];
}

export function emptyStats(): SimStats {
  return {
    rounds: 0,
    stakeCx: 0,
    winCx: 0,
    winSqX: 0,
    hits: 0,
    ldw: 0,
    netWins: 0,
    nearMiss: 0,
    baseLineCx: 0,
    baseInstantCx: 0,
    respins: 0,
    fsCount: 0,
    sfsCount: 0,
    fsWinCx: 0,
    sfsWinCx: 0,
    bonusSpins: 0,
    maxWinX: 0,
    maxWinRound: -1,
    capped: 0,
    buckets: new Array<number>(BUCKETS.length + 1).fill(0),
    bucketWinCx: new Array<number>(BUCKETS.length + 1).fill(0),
  };
}

export function bucketIndex(winX: number): number {
  if (winX <= 0) return 0;
  let i = 1;
  while (i < BUCKETS.length && winX >= (BUCKETS[i] ?? Infinity)) i++;
  return i;
}

export function addRound(s: SimStats, r: RoundResult, c?: CompiledGame): void {
  const stakeCx = (r.stake * 100) / r.request.bet;
  const winX = r.totalWinCx / 100;
  s.rounds++;
  s.stakeCx += stakeCx;
  s.winCx += r.totalWinCx;
  s.winSqX += winX * winX;
  if (r.totalWinCx > 0) s.hits++;
  if (isLossDisguisedAsWin(r)) s.ldw++;
  if (isNetWin(r)) s.netWins++;
  if (c && isNearMiss(c, r)) s.nearMiss++;
  let baseRaw = 0;
  if (r.base) {
    let lines = 0;
    let inst = 0;
    for (const st of [r.base, ...r.respins]) {
      for (const lw of st.lineWins) lines += lw.payCx;
      inst += st.collectedCx;
    }
    // Si la fase base sola alcanzó el tope, repartir lo pagado proporcionalmente.
    const raw = lines + inst;
    baseRaw = raw;
    const paid = r.bonus ? raw : Math.min(raw, r.totalWinCx);
    s.baseLineCx += raw > 0 ? (lines * paid) / raw : 0;
    s.baseInstantCx += raw > 0 ? (inst * paid) / raw : 0;
    s.respins += r.respins.length;
  }
  if (r.bonus) {
    s.bonusSpins += r.bonus.spins.length;
    // Lo que el bonus aporta realmente tras el tope (la fase base nunca supera el tope por sí sola
    // salvo que la ronda termine en la fase base, en cuyo caso no hay bonus).
    const paidBonusCx = r.totalWinCx - baseRaw;
    if (r.bonus.kind === 'FS') {
      s.fsCount++;
      s.fsWinCx += paidBonusCx;
    } else {
      s.sfsCount++;
      s.sfsWinCx += paidBonusCx;
    }
  }
  if (r.capped) s.capped++;
  if (winX > s.maxWinX) {
    s.maxWinX = winX;
    s.maxWinRound = s.rounds - 1;
  }
  const b = bucketIndex(winX);
  s.buckets[b] = (s.buckets[b] ?? 0) + 1;
  s.bucketWinCx[b] = (s.bucketWinCx[b] ?? 0) + r.totalWinCx;
}

export function mergeStats(a: SimStats, b: SimStats): SimStats {
  const out = emptyStats();
  const keys = [
    'rounds',
    'stakeCx',
    'winCx',
    'winSqX',
    'hits',
    'ldw',
    'netWins',
    'nearMiss',
    'baseLineCx',
    'baseInstantCx',
    'respins',
    'fsCount',
    'sfsCount',
    'fsWinCx',
    'sfsWinCx',
    'bonusSpins',
    'capped',
  ] as const;
  for (const k of keys) out[k] = a[k] + b[k];
  if (a.maxWinX >= b.maxWinX) {
    out.maxWinX = a.maxWinX;
    out.maxWinRound = a.maxWinRound;
  } else {
    out.maxWinX = b.maxWinX;
    out.maxWinRound = b.maxWinRound;
  }
  out.buckets = a.buckets.map((v, i) => v + (b.buckets[i] ?? 0));
  out.bucketWinCx = a.bucketWinCx.map((v, i) => v + (b.bucketWinCx[i] ?? 0));
  return out;
}

export interface SimSummary {
  rounds: number;
  rtp: number;
  /** Error estándar del RTP. */
  rtpStdErr: number;
  rtpCi95: [number, number];
  hitFrequency: number;
  /** Fracción de rondas que son pérdida disfrazada de victoria. */
  ldwRate: number;
  /** Fracción de rondas con ganancia neta real. */
  netWinRate: number;
  /** Fracción de rondas con casi-premio (requiere pasar el juego compilado a addRound). */
  nearMissRate: number;
  /** Desviación típica del premio por ronda, en múltiplos del coste. */
  stdDev: number;
  rtpBaseLines: number;
  rtpBaseInstant: number;
  rtpFS: number;
  rtpSFS: number;
  fsFrequency: number;
  sfsFrequency: number;
  avgFsWinX: number;
  avgSfsWinX: number;
  avgBonusSpins: number;
  /** Respins del Colector por ronda. */
  respinRate: number;
  maxWinX: number;
  cappedRounds: number;
  distribution: { range: string; rounds: number; probability: number; rtpShare: number }[];
}

export function summarize(s: SimStats): SimSummary {
  const n = Math.max(1, s.rounds);
  const costX = s.stakeCx / 100 / n; // coste medio por ronda en x
  const meanX = s.winCx / 100 / n;
  const varX = Math.max(0, s.winSqX / n - meanX * meanX);
  const rtp = s.stakeCx > 0 ? s.winCx / s.stakeCx : 0;
  const se = costX > 0 ? Math.sqrt(varX / n) / costX : 0;
  const bonuses = s.fsCount + s.sfsCount;
  const label = (i: number): string => {
    if (i === 0) return '0';
    const lo = BUCKETS[i - 1] ?? 0;
    const hi = BUCKETS[i];
    return hi === undefined ? `≥${lo}x` : `[${lo}x, ${hi}x)`;
  };
  return {
    rounds: s.rounds,
    rtp,
    rtpStdErr: se,
    rtpCi95: [rtp - 1.96 * se, rtp + 1.96 * se],
    hitFrequency: s.hits / n,
    ldwRate: s.ldw / n,
    netWinRate: s.netWins / n,
    nearMissRate: s.nearMiss / n,
    stdDev: costX > 0 ? Math.sqrt(varX) / costX : 0,
    rtpBaseLines: s.stakeCx ? s.baseLineCx / s.stakeCx : 0,
    rtpBaseInstant: s.stakeCx ? s.baseInstantCx / s.stakeCx : 0,
    rtpFS: s.stakeCx ? s.fsWinCx / s.stakeCx : 0,
    rtpSFS: s.stakeCx ? s.sfsWinCx / s.stakeCx : 0,
    fsFrequency: s.fsCount / n,
    sfsFrequency: s.sfsCount / n,
    avgFsWinX: s.fsCount ? s.fsWinCx / 100 / s.fsCount : 0,
    avgSfsWinX: s.sfsCount ? s.sfsWinCx / 100 / s.sfsCount : 0,
    avgBonusSpins: bonuses ? s.bonusSpins / bonuses : 0,
    respinRate: s.respins / n,
    maxWinX: s.maxWinX,
    cappedRounds: s.capped,
    distribution: s.buckets.map((count, i) => ({
      range: label(i),
      rounds: count,
      probability: count / n,
      rtpShare: s.stakeCx ? (s.bucketWinCx[i] ?? 0) / s.stakeCx : 0,
    })),
  };
}
