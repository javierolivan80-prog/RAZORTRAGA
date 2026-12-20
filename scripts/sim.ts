/**
 * Simulador Monte Carlo.
 *   npm run sim -- --spins 10000000 --seed 42 [--mode spin|buyFS|buySFS] [--boost] [--workers 4] [--json out.json]
 *
 * Reproducible para un mismo (seed, workers): el hilo k usa la semilla derivada seed ⊕ k·φ.
 */
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { DESIGN_TARGETS, GAME_CONFIG } from '../config/game.ts';
import {
  Xoshiro128ss,
  addRound,
  compileGame,
  emptyStats,
  mergeStats,
  playRound,
  summarize,
  type RoundMode,
  type SimStats,
  type SimSummary,
} from '../engine/index.ts';

interface Job {
  spins: number;
  seed: number;
  mode: RoundMode;
  boost: boolean;
}

export function deriveSeed(seed: number, worker: number): number {
  return (seed ^ Math.imul(worker, 0x9e3779b1)) >>> 0;
}

export function runJob(job: Job): SimStats {
  const game = compileGame(GAME_CONFIG);
  const rng = new Xoshiro128ss(job.seed);
  const stats = emptyStats();
  const bet = GAME_CONFIG.bet.levels[0] ?? 100;
  for (let i = 0; i < job.spins; i++) {
    addRound(stats, playRound(game, rng, { bet, mode: job.mode, boost: job.boost }), game);
  }
  return stats;
}

export interface Verdict {
  ok: boolean;
  checks: { name: string; ok: boolean; detail: string }[];
}

/**
 * Comprueba la simulación (modo spin sin boost) contra los objetivos de diseño.
 * RTP: el objetivo debe caer dentro del IC 99 % medido y la media medida a ≤ tolerancia + 2,58·EE
 * (con σ ≈ 20× el coste, 10 M de rondas dan un EE ≈ 0,6 pp: la tolerancia de diseño sola no es comprobable).
 */
export function verify(sum: SimSummary): Verdict {
  const t = DESIGN_TARGETS;
  const z99 = 2.576;
  const lo = sum.rtp - z99 * sum.rtpStdErr;
  const hi = sum.rtp + z99 * sum.rtpStdErr;
  const rel = (got: number, want: number): number => Math.abs(got - want) / want;
  const checks = [
    {
      name: 'RTP dentro del IC 99 %',
      ok: t.rtp >= lo && t.rtp <= hi,
      detail: `objetivo ${(t.rtp * 100).toFixed(2)} %, IC99 ${(lo * 100).toFixed(2)}–${(hi * 100).toFixed(2)} %`,
    },
    {
      name: 'Frecuencia de Free Spins',
      ok: rel(sum.fsFrequency, t.fsPerRound) <= t.fsRelTolerance,
      detail: `1/${(1 / sum.fsFrequency).toFixed(1)} frente a 1/${(1 / t.fsPerRound).toFixed(0)} (±${t.fsRelTolerance * 100} %)`,
    },
    {
      name: 'Frecuencia de Super Free Spins',
      ok: rel(sum.sfsFrequency, t.sfsPerRound) <= t.sfsRelTolerance,
      detail: `1/${(1 / sum.sfsFrequency).toFixed(1)} frente a 1/${(1 / t.sfsPerRound).toFixed(0)} (±${t.sfsRelTolerance * 100} %)`,
    },
  ];
  return { ok: checks.every((c) => c.ok), checks };
}

function parseArgs(argv: string[]): Job & { workers: number; json: string | null } {
  const get = (name: string): string | undefined => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const spins = Number(get('spins') ?? 1_000_000);
  const seed = Number(get('seed') ?? 42);
  const mode = (get('mode') ?? 'spin') as RoundMode;
  const workers = Number(get('workers') ?? Math.min(4, availableParallelism()));
  if (!Number.isInteger(spins) || spins <= 0) throw new Error('--spins inválido');
  if (!Number.isInteger(seed)) throw new Error('--seed inválido');
  if (!['spin', 'buyFS', 'buySFS'].includes(mode)) throw new Error('--mode inválido');
  if (!Number.isInteger(workers) || workers < 1) throw new Error('--workers inválido');
  return { spins, seed, mode, boost: argv.includes('--boost'), workers, json: get('json') ?? null };
}

const pct = (x: number, d = 3): string => `${(x * 100).toFixed(d)} %`;
const oneIn = (p: number): string => (p > 0 ? `1 de cada ${(1 / p).toFixed(1)}` : '—');

export function formatReport(sum: SimSummary, job: Job & { workers: number }, ms: number): string {
  const lines = [
    `Nebula Rift — simulación Monte Carlo`,
    `  modo=${job.mode}${job.boost ? '+boost' : ''}  rondas=${sum.rounds.toLocaleString('es-ES')}  semilla=${job.seed}  hilos=${job.workers}  tiempo=${(ms / 1000).toFixed(1)} s`,
    ``,
    `  RTP                 ${pct(sum.rtp)}   (IC95 ${pct(sum.rtpCi95[0])} – ${pct(sum.rtpCi95[1])}, EE ${pct(sum.rtpStdErr)})`,
    `    líneas base       ${pct(sum.rtpBaseLines)}`,
    `    cometas base      ${pct(sum.rtpBaseInstant)}`,
    `    Free Spins        ${pct(sum.rtpFS)}`,
    `    Super Free Spins  ${pct(sum.rtpSFS)}`,
    `  Hit frequency       ${pct(sum.hitFrequency, 2)}`,
    `    ganancia neta     ${pct(sum.netWinRate, 2)}   (premio > coste)`,
    `    pérdida disfrazada ${pct(sum.ldwRate, 2)}  (0 < premio ≤ coste: suena a premio, es pérdida)`,
    `  Casi-premios        ${pct(sum.nearMissRate, 2)}   (2 balizas sin bonus)`,
    `  Volatilidad (σ)     ${sum.stdDev.toFixed(2)} × coste por ronda`,
    `  Free Spins          ${oneIn(sum.fsFrequency)}   media ${sum.avgFsWinX.toFixed(2)}x`,
    `  Super Free Spins    ${oneIn(sum.sfsFrequency)}   media ${sum.avgSfsWinX.toFixed(2)}x`,
    `  Tiradas por bonus   ${sum.avgBonusSpins.toFixed(2)}`,
    `  Máx. premio         ${sum.maxWinX.toFixed(2)}x   (rondas en tope: ${sum.cappedRounds})`,
    ``,
    `  Distribución de premios (x apuesta)`,
    `    tramo                 rondas          prob.        aporte RTP`,
    ...sum.distribution.map(
      (d) =>
        `    ${d.range.padEnd(18)} ${String(d.rounds).padStart(12)}   ${pct(d.probability, 4).padStart(11)}   ${pct(d.rtpShare).padStart(10)}`,
    ),
  ];
  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const t0 = performance.now();
  const per = Math.floor(args.spins / args.workers);
  const jobs: Job[] = Array.from({ length: args.workers }, (_, k) => ({
    spins: k === args.workers - 1 ? args.spins - per * (args.workers - 1) : per,
    seed: deriveSeed(args.seed, k),
    mode: args.mode,
    boost: args.boost,
  }));
  const parts =
    args.workers === 1
      ? [runJob(jobs[0] as Job)]
      : await Promise.all(
          jobs.map(
            (job) =>
              new Promise<SimStats>((resolve, reject) => {
                const w = new Worker(new URL(import.meta.url), {
                  workerData: job,
                  execArgv: process.execArgv,
                });
                w.once('message', (m: SimStats) => {
                  resolve(m);
                });
                w.once('error', reject);
              }),
          ),
        );
  const total = parts.reduce(mergeStats, emptyStats());
  const sum = summarize(total);
  console.log(formatReport(sum, args, performance.now() - t0));
  if (process.argv.includes('--verify')) {
    const v = verify(sum);
    console.log('\n  Verificación contra el diseño');
    for (const c of v.checks) console.log(`    ${c.ok ? 'OK ' : 'FALLO'}  ${c.name}: ${c.detail}`);
    if (!v.ok) process.exitCode = 1;
  }
  if (args.json) writeFileSync(args.json, JSON.stringify({ args, summary: sum }, null, 2));
}

if (isMainThread) {
  if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
    main().catch((e: unknown) => {
      console.error(e);
      process.exit(1);
    });
  }
} else {
  parentPort?.postMessage(runJob(workerData as Job));
}
