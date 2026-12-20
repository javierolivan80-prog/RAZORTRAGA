/**
 * Calibración por descomposición (menor varianza que una simulación directa):
 *   RTP_base = líneas + cometas + P(FS)·E[FS] + P(SFS)·E[SFS]
 *   RTP_boost = (líneas' + cometas' + P'(FS)·E[FS] + P'(SFS)·E[SFS]) / 1,2
 *   RTP_compraFS = E[FS] / 100,  RTP_compraSFS = E[SFS] / 250
 * Las componentes de bonus se estiman comprando bonus (muchos más bonus por segundo).
 *
 *   npm run calibrate -- [--base 4000000] [--bonus 400000] [--seed 7]
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { GAME_CONFIG } from '../config/game.ts';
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
} from '../engine/index.ts';

interface Job {
  spins: number;
  seed: number;
  mode: RoundMode;
  boost: boolean;
}

function runJob(job: Job): SimStats {
  const game = compileGame(GAME_CONFIG);
  const rng = new Xoshiro128ss(job.seed);
  const s = emptyStats();
  const bet = GAME_CONFIG.bet.levels[0] ?? 100;
  for (let i = 0; i < job.spins; i++)
    addRound(s, playRound(game, rng, { bet, mode: job.mode, boost: job.boost }));
  return s;
}

async function parallel(
  spins: number,
  seed: number,
  mode: RoundMode,
  boost: boolean,
): Promise<SimStats> {
  const workers = Math.min(4, availableParallelism());
  const per = Math.ceil(spins / workers);
  const parts = await Promise.all(
    Array.from(
      { length: workers },
      (_, k) =>
        new Promise<SimStats>((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: {
              spins: per,
              seed: (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0,
              mode,
              boost,
            },
            execArgv: process.execArgv,
          });
          w.once('message', resolve);
          w.once('error', reject);
        }),
    ),
  );
  return parts.reduce(mergeStats, emptyStats());
}

const pct = (x: number): string => `${(x * 100).toFixed(3)} %`;

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const get = (n: string, d: number): number => {
    const i = argv.indexOf(`--${n}`);
    return i >= 0 ? Number(argv[i + 1]) : d;
  };
  const baseN = get('base', 4_000_000);
  const bonusN = get('bonus', 400_000);
  const seed = get('seed', 7);
  const target = 0.9627;

  const [base, boost, fs, sfs] = await Promise.all([
    parallel(baseN, seed, 'spin', false),
    parallel(baseN, seed + 1, 'spin', true),
    parallel(bonusN, seed + 2, 'buyFS', false),
    parallel(Math.ceil(bonusN / 2), seed + 3, 'buySFS', false),
  ]);
  const b = summarize(base);
  const bb = summarize(boost);
  const f = summarize(fs);
  const sf = summarize(sfs);
  const eFS = fs.winCx / 100 / fs.rounds;
  const eSFS = sfs.winCx / 100 / sfs.rounds;

  const compose = (s: SimStats, cost: number): number => {
    const n = s.rounds;
    const lines = s.baseLineCx / 100 / n;
    const inst = s.baseInstantCx / 100 / n;
    return (lines + inst + (s.fsCount / n) * eFS + (s.sfsCount / n) * eSFS) / cost;
  };
  const rtpBase = compose(base, 1);
  const rtpBoost = compose(boost, GAME_CONFIG.bet.boostCostPercent / 100);

  console.log(`Calibración (objetivo ${pct(target)})`);
  console.log(
    `  Base     RTP compuesto ${pct(rtpBase)}  [directo ${pct(b.rtp)} ± ${pct(b.rtpStdErr)}]`,
  );
  console.log(
    `           líneas ${pct(b.rtpBaseLines)}  monedas (Colector) ${pct(b.rtpBaseInstant)}  respins/ronda ${b.respinRate.toFixed(4)}  hit ${pct(b.hitFrequency)}  FS 1/${(1 / b.fsFrequency).toFixed(0)}  SFS 1/${(1 / b.sfsFrequency).toFixed(0)}`,
  );
  console.log(
    `           aporte FS ${pct(b.fsFrequency * eFS)}  aporte SFS ${pct(b.sfsFrequency * eSFS)}`,
  );
  console.log(
    `  Boost    RTP compuesto ${pct(rtpBoost)}  FS 1/${(1 / bb.fsFrequency).toFixed(0)}  SFS 1/${(1 / bb.sfsFrequency).toFixed(0)}`,
  );
  console.log(
    `  Compra FS   E=${eFS.toFixed(2)}x  RTP ${pct(f.rtp)} ± ${pct(f.rtpStdErr)}  tiradas ${f.avgBonusSpins.toFixed(2)}  máx ${f.maxWinX}x  σ ${f.stdDev.toFixed(2)}`,
  );
  console.log(
    `  Compra SFS  E=${eSFS.toFixed(2)}x  RTP ${pct(sf.rtp)} ± ${pct(sf.rtpStdErr)}  tiradas ${sf.avgBonusSpins.toFixed(2)}  máx ${sf.maxWinX}x  σ ${sf.stdDev.toFixed(2)}`,
  );
}

if (isMainThread) {
  main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
} else {
  parentPort?.postMessage(runJob(workerData as Job));
}
