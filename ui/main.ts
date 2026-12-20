/**
 * Controlador de la interfaz. Solo presenta lo que devuelve el motor: nunca decide premios.
 *
 * Parámetros de URL (para pruebas/depuración):
 *   ?seed=N     RNG con semilla (si no, crypto.getRandomValues)
 *   ?balance=C  saldo inicial en créditos
 *   ?speed=F    factor de duración de animaciones (0 = instantáneo)
 *   ?motion=reduce  fuerza movimiento reducido
 *   ?reminder=S aviso de realidad cada S segundos (pruebas)
 *   ?realistic=0|1  fuerza el modo honesto / realista (si no, la opción guardada; por defecto realista)
 *   ?persist=1  guarda/restaura la sesión aunque se pase ?balance (por defecto, ?balance la desactiva)
 *
 * Una única fuente de aleatoriedad decide el juego: `rng` (crypto o xoshiro con semilla). Math.random
 * solo se usa en efectos visuales/sonoros (partículas, ruido), nunca en resultados.
 */
import { GAME_CONFIG } from '../config/game.ts';
import {
  CryptoRng,
  GameSession,
  Xoshiro128ss,
  addRound,
  anticipationReels,
  emptyTruthLog,
  isLossDisguisedAsWin,
  parseTruthLog,
  recordRound,
  type TruthLog,
  compileGame,
  emptyStats,
  playRound,
  stakeFor,
  summarize,
  type RoundMode,
  type RoundRequest,
  type RoundResult,
  type Rng,
  type StageResult,
} from '../engine/index.ts';
import { SynthAudio } from './audio.ts';
import {
  afterAutoplayRound,
  formatCredits,
  startAutoplay,
  stepBet,
  stopAutoplay,
  celebrationRank,
  celebrationTier,
  countUpMs,
  formatDuration,
  reminderDue,
  resultMessage,
  REMINDER_INTERVAL_MS,
  realisticMessage,
  realisticTier,
  truthReport,
  type Celebration,
  type AutoplaySettings,
  type AutoplayState,
} from './logic.ts';
import { ReelView, type ReelPlan } from './reels.ts';
import { drawSymbol } from './symbols.ts';

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- conversión tipada de getElementById
const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta #${id}`);
  return el as T;
};

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const rng: Rng = seedParam !== null ? new Xoshiro128ss(Number(seedParam)) : new CryptoRng();
const startBalance =
  params.get('balance') !== null
    ? Math.round(Number(params.get('balance')) * 1000)
    : GAME_CONFIG.bet.startingBalance;
const speedParam = params.get('speed');
const baseSpeed = speedParam !== null ? Math.max(0, Number(speedParam)) : 1;
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion = (): boolean => params.get('motion') === 'reduce' || motionQuery.matches;

const game = compileGame(GAME_CONFIG);

// ------------------------------------------------------------------ sesión persistente
/** Clave de almacenamiento de la sesión (saldo ficticio, estadísticas y registro de la verdad). */
const STORAGE_KEY = 'nebula-session-v1';
const persist = params.get('balance') === null || params.get('persist') === '1';

interface Saved {
  session: unknown;
  truth: unknown;
}

function loadSaved(): { session: GameSession; truth: TruthLog } | null {
  if (!persist) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Saved>;
    const truth = parseTruthLog(data.truth);
    if (!truth) return null;
    return { session: GameSession.restore(game, rng, data.session), truth };
  } catch {
    // Datos corruptos o manipulados: se empieza de cero (y se avisa en el mensaje).
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

const restored = loadSaved();
let session = restored?.session ?? new GameSession(game, rng, startBalance);
let truth: TruthLog = restored?.truth ?? emptyTruthLog();
let pageStart = Date.now();
/** Tiempo jugado total (sesiones anteriores restauradas + esta página). */
const playedMs = (): number => truth.playedMs + (Date.now() - pageStart);

function saveSession(): void {
  if (!persist) return;
  const data: Saved = {
    session: session.snapshot(),
    truth: { ...truth, playedMs: playedMs() },
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Almacenamiento lleno o bloqueado: el juego sigue, solo no se guarda.
  }
}
/** Opciones del jugador. */
let realistic =
  params.get('realistic') !== null
    ? params.get('realistic') !== '0'
    : localStorage.getItem('nebula-realistic') !== '0';
let lowFlash = localStorage.getItem('nebula-lowflash') === '1';
const audio = new SynthAudio(localStorage.getItem('nebula-muted') === '1');
const view = await ReelView.create(
  $<HTMLCanvasElement>('reels'),
  reducedMotion,
  GAME_CONFIG.symbols.map((sym) => sym.id),
);
view.bus.on('reelStop', () => {
  audio.play('stop');
});
view.bus.on('revealCell', () => {
  audio.play('flip');
});
view.bus.on('coinHop', (e) => {
  audio.play('hop', e.index);
});
view.bus.on('coinValue', (e) => {
  audio.play('coin', e.cx / 100);
});
view.bus.on('multiCharge', () => {
  audio.play('charge');
});
view.bus.on('multiApply', () => {
  audio.play('multi');
});
view.bus.on('collectStart', () => {
  audio.play('whoosh');
});
view.bus.on('collectHit', (e) => {
  audio.play('collect', e.index);
});
view.bus.on('collectDone', () => {
  audio.play('collectBoom');
});
view.bus.on('respin', () => {
  audio.play('respin');
});
view.bus.on('anticipation', () => {
  audio.play('tension');
});
view.bus.on('stackRecharge', () => {
  audio.play('flip');
});
view.bus.on('suspenseStart', () => {
  audio.play('riser');
});
view.bus.on('suspenseBeat', (e) => {
  audio.play('heartbeat', e.index);
});
view.bus.on('revealSlam', () => {
  audio.play('slam');
});
view.bus.on('stackAnticipate', () => {
  audio.play('rumble');
});
view.bus.on('stackLand', () => {
  audio.play('land');
});
view.bus.on('stackExtend', () => {
  audio.play('bonus');
});
view.bus.on('bonusBoom', () => {
  audio.play('land');
});
view.bus.on('bonusTitleLand', (e) => {
  audio.play('hop', e.index);
});
view.bus.on('bonusLine', () => {
  audio.play('flip');
});
view.bus.on('countTick', () => {
  audio.play('tick');
});
view.bus.on('countDone', (e) => {
  audio.play(e.celebrate ? 'jackpot' : 'click');
});
view.bus.on('multiplierUp', () => {
  audio.play('multi');
});
const qualityParam = params.get('quality');
const savedQuality = qualityParam ?? localStorage.getItem('nebula-quality') ?? 'auto';
const NAMES = new Map(GAME_CONFIG.symbols.map((s) => [s.id, s.name]));
/** Revelados que merecen golpe extra: comodín, monedas y símbolos altos. */
const PREMIUM = new Set(['void', 'comet', 'planet', 'moon', 'rocket', 'star']);

// ------------------------------------------------------------------ estado UI
let betIndex = GAME_CONFIG.bet.defaultLevel;
let busy = false;
/** Turbo (opcional, lo activa el jugador): animaciones al 45 % de su duración. */
let turbo = localStorage.getItem('nebula-turbo') === '1';
const roundSpeed = (): number => baseSpeed * (turbo ? 0.45 : 1);
let speedFactor = roundSpeed();
let displayedBalance = session.balance;
let autoplay: AutoplayState | null = null;
let roundCounter = 0;
const savedReminderMin = Number(localStorage.getItem('nebula-reminder-min') ?? '0');
let reminderMs =
  params.get('reminder') !== null
    ? Number(params.get('reminder')) * 1000
    : savedReminderMin > 0
      ? savedReminderMin * 60_000
      : REMINDER_INTERVAL_MS;
/** Avisos ya mostrados (al restaurar, no se repiten los de sesiones anteriores). */
let remindersShown = Math.floor(playedMs() / reminderMs);
let lastResult: RoundResult | null = null;

const bet = (): number => GAME_CONFIG.bet.levels[betIndex] ?? 100;
const boostOn = (): boolean => $<HTMLInputElement>('boost').checked;

function wait(ms: number): Promise<void> {
  const d = ms * speedFactor * (reducedMotion() ? 0.3 : 1);
  return d <= 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, d));
}

function setMessage(text: string): void {
  $('message').textContent = text;
}

// ------------------------------------------------------------------ render de controles
function renderControls(): void {
  $('balance').textContent = formatCredits(displayedBalance);
  $('bet').textContent = formatCredits(bet());
  $('buy-balance').textContent = formatCredits(displayedBalance);
  $('buy-bet').textContent = formatCredits(bet());
  $('cost-fs').textContent = formatCredits(bet() * GAME_CONFIG.buyCost.FS);
  $('cost-sfs').textContent = formatCredits(bet() * GAME_CONFIG.buyCost.SFS);
  const autoRunning = autoplay?.running === true;
  const lock = busy || autoRunning;
  $<HTMLButtonElement>('bet-down').disabled = lock || betIndex === 0;
  $<HTMLButtonElement>('bet-up').disabled = lock || betIndex === GAME_CONFIG.bet.levels.length - 1;
  $<HTMLButtonElement>('btn-bet-menu').disabled = lock;
  $<HTMLInputElement>('boost').disabled = lock;
  $<HTMLButtonElement>('btn-buy-menu').disabled = lock;
  $<HTMLButtonElement>('buy-fs').disabled = lock;
  $<HTMLButtonElement>('buy-sfs').disabled = lock;
  $<HTMLButtonElement>('btn-reset').disabled = lock;
  for (const id of [
    'auto-spins',
    'auto-win',
    'auto-bonus',
    'auto-low',
    'auto-loss',
    'auto-single',
  ]) {
    $<HTMLInputElement>(id).disabled = autoRunning;
  }
  $<HTMLButtonElement>('btn-spin').textContent = busy ? 'Acelerar' : 'Girar';
  $<HTMLButtonElement>('btn-spin').disabled = autoRunning && !busy;
  const autoBtn = $<HTMLButtonElement>('btn-auto');
  $('btn-auto-text').textContent = autoRunning ? 'Detener autoplay' : 'Iniciar autoplay';
  autoBtn.setAttribute('aria-pressed', String(autoRunning));
  autoBtn.classList.toggle('on', autoRunning);
  autoBtn.title = autoRunning ? 'Detener autoplay' : 'Iniciar autoplay';
  $('auto-count').textContent = autoRunning && autoplay ? String(autoplay.remaining) : '';
  $<HTMLButtonElement>('btn-auto-settings').disabled = autoRunning;
  $<HTMLButtonElement>('btn-spin').classList.toggle('busy', busy);
  const turboBtn = $<HTMLButtonElement>('btn-turbo');
  turboBtn.setAttribute('aria-pressed', String(turbo));
  turboBtn.classList.toggle('on', turbo);
  $<HTMLButtonElement>('btn-mute').textContent = audio.muted ? 'Sonido: no' : 'Sonido: sí';
  $<HTMLButtonElement>('btn-mute').setAttribute('aria-pressed', String(audio.muted));
}

function renderSessionStats(): void {
  const snap = session.snapshot();
  const s = snap.stats;
  const rtp = s.totalStaked > 0 ? (s.totalWon / s.totalStaked) * 100 : 0;
  const rows: [string, string][] = [
    ['Rondas', String(s.rounds)],
    ['Tiempo de sesión', formatDuration(playedMs())],
    ['Recargas ficticias', formatCredits(snap.topUps)],
    ['Apostado', formatCredits(s.totalStaked)],
    ['Ganado', formatCredits(s.totalWon)],
    ['Resultado neto', formatCredits(s.totalWon - s.totalStaked)],
    ['RTP de la sesión', `${rtp.toFixed(2)} %`],
    ['Rondas con premio', s.rounds ? `${((s.wins / s.rounds) * 100).toFixed(1)} %` : '—'],
    ['Bonus', String(s.bonuses)],
    ['Mayor premio', `${formatCredits(s.biggestWin)} (${s.biggestWinX.toFixed(2)}x)`],
  ];
  $('session-stats').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}

function modeLabel(r: RoundResult): string {
  if (r.request.mode === 'buyFS') return 'Compra FS';
  if (r.request.mode === 'buySFS') return 'Compra SFS';
  return r.request.boost ? 'Giro+Boost' : 'Giro';
}

function addHistory(r: RoundResult): void {
  const tr = document.createElement('tr');
  const bonus = r.bonus ? `${r.bonus.kind} (${r.bonus.spins.length})` : '—';
  const cells = [
    String(roundCounter),
    modeLabel(r),
    formatCredits(r.stake),
    formatCredits(r.totalWin),
    (r.totalWinCx / 100).toFixed(2),
    bonus + (r.capped ? ' · TOPE' : ''),
  ];
  for (const c of cells) {
    const td = document.createElement('td');
    td.textContent = c;
    tr.appendChild(td);
  }
  const body = $('history-body');
  body.prepend(tr);
  while (body.children.length > 100) body.lastElementChild?.remove();
}

function describeGrid(stage: StageResult): string {
  return stage.grid
    .map((col, r) => `Rodillo ${r + 1}: ${col.map((id) => NAMES.get(id) ?? id).join(', ')}`)
    .join('. ');
}

// ------------------------------------------------------------------ presentación
/** ¿Se reproducen las secuencias animadas? (no en modo instantáneo ni con movimiento reducido) */
const animated = (): boolean => speedFactor > 0 && !reducedMotion();

async function animateStage(
  stage: StageResult,
  winSoFar: { cx: number },
  betMc: number,
  hooks: { intense?: boolean; beforeReveal?: (() => Promise<void>) | undefined } = {},
): Promise<void> {
  audio.play('spin');
  // Rejilla de los rodillos tal cual (las "?" sueltas ya son nebulosas). Bajo las pilas queda el
  // símbolo real: así la celda donde aterriza una pila no muestra una "?" antes de tiempo.
  const shown = stage.reelGrid.map((col) => [...col]);
  const strips = GAME_CONFIG.reelSets[stage.reelSet];
  const plans: ReelPlan[] = shown.map((final, r) => ({
    strip: strips[r] ?? [],
    stop: stage.stops[r] ?? 0,
    final,
  }));
  view.setTimeScale(speedFactor > 0 ? 1 / speedFactor : 100);
  // Anticipación (solo juego base y respins): con 2 balizas a la vista, los rodillos restantes giran
  // más tiempo. El resultado ya está fijado; es la técnica que usan las tragaperras reales.
  const anticipate = hooks.intense
    ? []
    : anticipationReels(stage.scatters, GAME_CONFIG.reels, GAME_CONFIG.trigger.scatters);
  await view.spin(plans, { instant: speedFactor <= 0 || reducedMotion(), anticipate });
  view.setGrid(shown);
  if (hooks.beforeReveal) await hooks.beforeReveal();
  if (stage.reveal) {
    if (animated()) {
      const cells: [number, number][] = [];
      for (const [r, col] of stage.mysteryMask.entries()) {
        for (const [f, m] of col.entries()) if (m) cells.push([r, f]);
      }
      await wait(120);
      await view.seq.mysterySuspense(cells, hooks.intense ?? false);
      audio.play('reveal');
      await view.seq.revealMystery(cells, stage.reveal, stage.grid, PREMIUM.has(stage.reveal));
      view.flash();
    } else {
      await wait(350);
      view.flash();
      audio.play('reveal');
      view.setGrid(stage.grid);
    }
    setMessage(`Las nebulosas revelan: ${NAMES.get(stage.reveal) ?? stage.reveal}`);
  }
  $('grid-text').textContent = describeGrid(stage);
  await presentCoins(stage, betMc);
  const winCells: [number, number][] = [
    ...stage.lineWins.flatMap((l) => l.positions.map(([r, f]) => [r, f] as [number, number])),
    ...(stage.collectedCx > 0
      ? stage.instantWins.map((w) => [w.reel, w.row] as [number, number])
      : []),
  ];
  if (winCells.length) {
    view.setWinCells(winCells);
    view.playWin(
      winCells.map(([reel, row]) => ({
        reel,
        row,
        id: view.grid[reel]?.[row] || (stage.grid[reel]?.[row] ?? 'dust'),
      })),
    );
  }
  const lines = stage.lineWins;
  const maxShow = speedFactor < 0.5 ? 0 : 6;
  for (const lw of lines.slice(0, maxShow)) {
    view.showLine(lw.positions, lw.symbol);
    setMessage(
      `Línea ${lw.line + 1}: ${lw.count} × ${NAMES.get(lw.symbol) ?? lw.symbol} = ${formatCredits((lw.payCx * stage.multiplier * betMc) / 100)}`,
    );
    await wait(380);
  }
  if (stage.winCx > 0) {
    winSoFar.cx += stage.winCx;
    $('hud-win').textContent = formatCredits((winSoFar.cx * betMc) / 100);
    view.setWinMeter(`TOTAL ${formatCredits((winSoFar.cx * betMc) / 100)}`);
    if (lines.length) audio.play('win');
  }
}

/**
 * Monedas, Multi y Colector de una fase. Todo lo decide el motor: aquí solo se enseña.
 *  1. Las monedas saltan y muestran su valor (x apuesta) dentro de su celda.
 *  2. Si se cobran: los Multi multiplican todas las monedas.
 *  3. Juego base: el Colector las recoge (vuelan hacia él). Bonus: se cobran solas × multiplicador.
 */
async function presentCoins(stage: StageResult, betMc: number): Promise<void> {
  if (!stage.instantWins.length && !stage.multis.length) return;
  const coins = stage.instantWins.map((w) => ({ reel: w.reel, row: w.row, cx: w.prizeCx }));
  const credits = (cx: number): string => formatCredits((cx * betMc) / 100);
  const valueGrid = (factor: number): string[][] =>
    stage.grid.map((col, r) =>
      col.map((id, f) => {
        const c = coins.find((k) => k.reel === r && k.row === f);
        if (c) return `comet:${c.cx * factor}`;
        const m = stage.multis.find((k) => k.reel === r && k.row === f);
        return m ? `multi:${m.value}` : id;
      }),
    );
  const collected = stage.collectedCx > 0;
  const factor = stage.coinMultiplier;
  if (animated()) {
    if (coins.length) await view.seq.coinValues(coins);
    view.setGrid(valueGrid(1));
    if (!collected) {
      if (coins.length) {
        setMessage('Monedas sin Colector: no se cobran esta vez.');
        await wait(500);
      }
      return;
    }
    if (factor > 1 && stage.multis.length) {
      setMessage(`¡MULTI x${factor}! Todas las monedas se multiplican.`);
      await view.seq.multiplyCoins(stage.multis, coins, factor);
    }
    const mult = coins.map((c) => ({ ...c, cx: c.cx * factor }));
    view.setGrid(valueGrid(factor));
    const col = stage.collectors[0];
    if (col) {
      setMessage('¡COLECTOR! Recoge todas las monedas.');
      await view.seq.collectCoins(col, mult, (cx) => credits(cx));
      view.setLabels([{ reel: col.reel, row: col.row, text: credits(stage.collectedCx) }]);
      setMessage(`Colector: ${credits(stage.collectedCx)} créditos ficticios. ¡Respin gratis!`);
      await wait(400);
    } else {
      // Bonus: autocobro con el multiplicador de la tirada.
      view.setLabels(
        mult.map((c) => ({ reel: c.reel, row: c.row, text: credits(c.cx * stage.multiplier) })),
      );
      audio.play('win');
      await wait(500);
    }
  } else {
    view.setGrid(valueGrid(collected ? factor : 1));
    if (collected) {
      const col = stage.collectors[0];
      view.setLabels(
        col
          ? [{ reel: col.reel, row: col.row, text: credits(stage.collectedCx) }]
          : coins.map((c) => ({
              reel: c.reel,
              row: c.row,
              text: credits(c.cx * factor * stage.multiplier),
            })),
      );
      audio.play('win');
      await wait(300);
    }
  }
}

async function present(r: RoundResult): Promise<void> {
  const winSoFar = { cx: 0 };
  const betMc = r.request.bet;
  $('hud-win').textContent = formatCredits(0);
  $('hud-mult').textContent = '—';
  $('hud-bonus').textContent = '—';
  view.setWinMeter(null);
  if (r.base) await animateStage(r.base, winSoFar, betMc);
  for (const [i, rs] of r.respins.entries()) {
    $('hud-bonus').textContent = `Respin ${i + 1}`;
    if (animated()) await view.seq.respinCard(i + 1);
    else {
      audio.play('respin');
      await wait(250);
    }
    view.clearWin();
    view.setLabels([]);
    setMessage(`Respin ${i + 1} gratis del Colector`);
    await animateStage(rs, winSoFar, betMc);
  }
  if (r.bonus) {
    const b = r.bonus;
    const title = b.kind === 'FS' ? 'FREE SPINS' : 'SUPER FREE SPINS';
    const accent = b.kind === 'FS' ? 0xe056fd : 0xff4fa3;
    const step = GAME_CONFIG.bonus[b.kind].multiplierStep;
    setMessage(`¡${title}! Las nebulosas bajan una fila por tirada y el multiplicador sube.`);
    $('hud-bonus').textContent = b.kind;
    if (animated()) {
      // Dispersores que activan el bonus (no en compra directa): se iluminan antes de la tarjeta.
      const scat = r.base?.scatters ?? [];
      if (scat.length > 0 && r.base) {
        const grid = r.base.grid;
        view.playWin(
          scat.map((c) => ({ reel: c.reel, row: c.row, id: grid[c.reel]?.[c.row] ?? c.symbol })),
        );
        audio.play('bonus');
        view.shake(10);
        view.fx.flash(0xffffff, 0.3, 0.5);
        await wait(1500);
        view.clearWin();
      }
      await view.seq.bonusIntro({
        kicker: b.bought ? 'BONUS COMPRADO' : '¡BONUS ACTIVADO!',
        title,
        lines: [
          `MULTIPLICADOR INICIAL  x${b.startMultiplier}`,
          `+${step} EN CADA TIRADA`,
          'LAS NEBULOSAS BAJAN UNA FILA POR TIRADA',
        ],
        accent,
      });
      view.setBonusMode(accent);
    } else {
      view.setBanner(title, `Multiplicador inicial x${b.startMultiplier}`);
      audio.play('bonus');
      await wait(1400);
      view.setBanner(null);
    }
    view.setMultiplierBadge(b.startMultiplier);
    for (const s of b.spins) {
      const prev = b.spins[s.index - 1];
      const dramatic = animated() && prev !== undefined;
      view.setSpinBadge(`TIRADA ${s.index + 1}`, animated());
      $('hud-bonus').textContent = `${b.kind} · tirada ${s.index + 1}`;
      if (dramatic) {
        // Orden de la tirada: las "?" vuelven a ser misterio → giran los rodillos con las pilas
        // quietas → las pilas bajan una fila (golpe) → sube el multiplicador → suspense → revelado.
        await view.seq.rechargeStacks();
      } else {
        view.setStacks(s.stacksBefore);
        view.setMultiplierBadge(s.multiplier);
        $('hud-mult').textContent = `x${s.multiplier}`;
      }
      await animateStage(s, winSoFar, betMc, {
        intense: true,
        beforeReveal: dramatic
          ? async () => {
              await view.seq.descendStacks(prev.stacksBefore, s.stacksBefore, {
                symbol: 'nebula',
                uncover: (r, f) => s.reelGrid[r]?.[f],
              });
              if (s.multiplier !== prev.multiplier) await view.seq.punchMultiplier(s.multiplier);
              view.setMultiplierBadge(s.multiplier);
              $('hud-mult').textContent = `x${s.multiplier}`;
            }
          : undefined,
      });
      if (s.retriggers > 0) {
        const revealed = s.reveal ? `${NAMES.get(s.reveal) ?? s.reveal} · ` : '';
        setMessage(`${revealed}¡${s.retriggers} baliza(s)! Las nebulosas se alargarán.`);
        audio.play('bonus');
        await wait(500);
      }
      await wait(animated() ? 450 : 250);
      if (!animated()) audio.play('nudge');
    }
    view.setStacks([]);
    view.setMultiplierBadge(null);
    view.setSpinBadge(null);
    if (animated()) {
      const bonusTotal = Math.min(r.totalWin, (b.winCx * betMc) / 100);
      await view.seq.bonusOutro({
        title: `TOTAL ${title}`,
        total: bonusTotal,
        format: (x) => formatCredits(x),
        detail: `${b.spins.length} TIRADAS · MULTIPLICADOR FINAL x${b.endMultiplier}`,
        accent,
        celebrate: tierFor(r) !== 'none',
      });
    }
    view.setBonusMode(null);
    const lastSpin = b.spins.at(-1);
    if (lastSpin) view.setGrid(lastSpin.grid);
  }
  const tier = tierFor(r);
  await celebrate(r, tier);
  const msg = realistic ? realisticMessage(r.totalWin) : resultMessage(r.totalWin, r.stake);
  if (r.capped) {
    setMessage(
      `Premio máximo de ${GAME_CONFIG.maxWinX.toLocaleString('es-ES')}x alcanzado. ${msg}`,
    );
  } else {
    setMessage(msg);
  }
}

/**
 * Modo realista: celebra como una tragaperras real (contra la apuesta base, también las pérdidas
 * disfrazadas). Modo honesto: solo celebra la ganancia neta frente al coste.
 */
function tierFor(r: RoundResult): Celebration {
  return realistic
    ? realisticTier(r.totalWin, r.request.bet, r.capped)
    : celebrationTier(r.totalWin, r.stake, r.capped);
}

const TITLES: Readonly<Record<Exclude<Celebration, 'none'>, string>> = {
  win: '¡PREMIO!',
  nice: '¡BUEN PREMIO!',
  big: '¡GRAN PREMIO!',
  mega: '¡MEGA PREMIO!',
  max: '¡PREMIO MÁXIMO!',
};

/**
 * Celebración proporcional al premio NETO (frente al coste). Sin fanfarria si no hay ganancia neta.
 * Todo es presentación: el importe ya lo decidió el motor.
 */
async function celebrate(r: RoundResult, tier: Celebration): Promise<void> {
  const total = r.totalWin;
  const hud = $('hud-win');
  if (tier === 'none') {
    hud.textContent = formatCredits(total);
    if (total > 0) view.setWinMeter(`TOTAL ${formatCredits(total)}`);
    return;
  }
  const rank = celebrationRank(tier);
  audio.play(rank >= 4 ? 'jackpot' : rank >= 2 ? 'bigWin' : 'win');
  view.celebrate(rank, rank >= 3);
  view.shake([0, 4, 8, 14, 20, 26][rank] ?? 0);
  if (rank >= 3) view.setBanner(TITLES[tier], '');
  const steps = 40;
  const dur = countUpMs(tier);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const eased = 1 - Math.pow(1 - t, 3);
    const v = Math.round(total * eased);
    hud.textContent = formatCredits(v);
    view.setWinMeter(`TOTAL ${formatCredits(v)}`, tier);
    if (rank >= 3) view.setBanner(TITLES[tier], `${formatCredits(v)} créditos ficticios`);
    if (i % 2 === 0) audio.play('tick');
    await wait(dur / steps);
  }
  hud.textContent = formatCredits(total);
  view.setWinMeter(`TOTAL ${formatCredits(total)}`, tier);
  if (rank >= 3) view.setBanner(TITLES[tier], `${formatCredits(total)} créditos ficticios`);
  await wait(rank >= 3 ? 1200 : 300);
  view.setBanner(null);
}

async function runRound(mode: RoundMode): Promise<boolean> {
  if (busy) {
    if (view.spinning) {
      truth.slamStops++;
      saveSession();
    }
    speedFactor = Math.min(speedFactor, 0.08);
    view.setTimeScale(1 / speedFactor);
    view.skipSpin();
    return false;
  }
  const req: RoundRequest = { bet: bet(), mode, boost: mode === 'spin' && boostOn() };
  if (!session.canAfford(req)) {
    audio.play('error');
    setMessage(
      `Saldo insuficiente: necesitas ${formatCredits(stakeFor(game, req))} y tienes ${formatCredits(session.balance)}. Baja la apuesta o reinicia los créditos ficticios.`,
    );
    return false;
  }
  busy = true;
  speedFactor = roundSpeed();
  const result = session.play(req);
  // Se guarda YA (antes de animar): recargar a mitad de la ronda no devuelve la apuesta ni pierde el premio.
  recordRound(truth, game, result, { turbo, autoplay: autoplay?.running === true });
  saveSession();
  lastResult = result;
  roundCounter++;
  displayedBalance -= result.stake;
  renderControls();
  try {
    await present(result);
  } finally {
    displayedBalance = session.balance;
    busy = false;
    speedFactor = roundSpeed();
    addHistory(result);
    autoQualityCheck();
    renderSessionStats();
    renderControls();
    renderTruth(isLossDisguisedAsWin(result));
    checkReminder();
    $('dbg-last').textContent = JSON.stringify(result, null, 1).slice(0, 20000);
    $('dbg-fps').textContent = view.fps > 0 ? view.fps.toFixed(0) : '—';
  }
  return true;
}

function checkReminder(): void {
  const elapsed = playedMs();
  if (!reminderDue(elapsed, remindersShown, reminderMs)) return;
  remindersShown = Math.floor(elapsed / reminderMs);
  const net = truth.won - truth.staked;
  $('reminder').hidden = false;
  $('reminder-text').textContent =
    `Aviso de realidad. Llevas ${formatDuration(elapsed)} jugando y ${truth.rounds} tiradas. ` +
    `Resultado neto de la sesión: ${formatCredits(net)} créditos ficticios ` +
    `(con dinero real serían ${eur(-net)} ${net <= 0 ? 'perdidos' : 'ganados'}). ` +
    `El juego no es una forma de ganar dinero; haz una pausa.`;
}

// ------------------------------------------------------------------ capa de transparencia
const eur = (mc: number): string =>
  `${(Math.abs(mc) / 1000).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
let lastLdw = truth.ldw;
let lastNear = truth.nearMiss;

/** Panel de sesión siempre visible. `ldwNow`: la ronda que acaba de terminar fue una pérdida disfrazada. */
function renderTruth(ldwNow = false): void {
  $('ts-rounds').textContent = String(truth.rounds);
  $('ts-time').textContent = formatDuration(playedMs());
  $('ts-staked').textContent = formatCredits(truth.staked);
  const net = truth.staked - truth.won;
  const netEl = $('ts-net');
  netEl.textContent = net >= 0 ? formatCredits(net) : `+${formatCredits(-net)} (ganas)`;
  netEl.classList.toggle('gain', net < 0);
  const bump = (id: string, value: number, before: number): void => {
    const el = $(id);
    el.textContent = String(value);
    if (value > before && !reducedMotion() && typeof el.animate === 'function') {
      el.animate(
        [
          { transform: 'scale(1.8)', color: '#ffffff' },
          { transform: 'scale(1)', color: '#ffd32a' },
        ],
        { duration: 600, easing: 'ease-out' },
      );
    }
  };
  bump('ts-ldw', truth.ldw, lastLdw);
  bump('ts-near', truth.nearMiss, lastNear);
  if (ldwNow && realistic) {
    $('ts-ldw').title =
      `La última ronda sonó a premio, pero devolvió menos (o lo mismo) de lo apostado.`;
  }
  lastLdw = truth.ldw;
  lastNear = truth.nearMiss;
}

function truthHtml(): string {
  const rep = truthReport(truth, playedMs(), bet(), 0.9627);
  const pct = (x: number): string => `${(x * 100).toFixed(1).replace('.', ',')} %`;
  const e2 = (n: number): string =>
    `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const lost = rep.lossEur >= 0;
  const rows: [string, string][] = [
    ['Tiradas', String(rep.rounds)],
    ['Tiempo jugado', formatDuration(rep.playedMs)],
    ['Apostado', e2(rep.stakedEur)],
    ['Recuperado', e2(rep.wonEur)],
    ['Rondas con «premio»', pct(rep.hitRate)],
    ['Rondas en las que de verdad ganaste', pct(rep.netWinRate)],
    ['Pérdida esperada a la larga con lo apostado (RTP 96,27 %)', e2(rep.expectedLossEur)],
  ];
  const tricks = rep.tricks
    .map(
      (t) =>
        `<li data-trick="${t.id}"><strong>${t.title}</strong>${t.id === 'decidido' ? '' : ` — ${t.count} ${t.count === 1 ? 'vez' : 'veces'}`}<br>${t.explain}</li>`,
    )
    .join('');
  return `
    <p class="truth-big${lost ? '' : ' gain'}" data-testid="truth-loss">${
      lost
        ? `Con dinero real habrías perdido ${e2(rep.lossEur)}.`
        : `Con dinero real irías ${e2(-rep.lossEur)} por encima. A la larga, la casa siempre gana: sigue jugando y lo devolverás.`
    }</p>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <h3>Si siguieras jugando así</h3>
    <p data-testid="truth-projection">A tu ritmo (${rep.spinsPerHour.toLocaleString('es-ES')} tiradas/hora) y con tu apuesta de ${e2(rep.betEur)}, la pérdida esperada es de <strong>${e2(rep.lossPerHourEur)} por hora</strong>: unos <strong>${e2(rep.lossPerYearEur)} al año</strong> jugando una hora al día. Las rachas buenas no cambian esta cuenta.</p>
    <h3>Trucos que actuaron en tu sesión</h3>
    <ol class="tricks" data-testid="truth-tricks">${tricks}</ol>`;
}

function openTruth(): void {
  $('truth-body').innerHTML = truthHtml();
  const d = $<HTMLDialogElement>('truth');
  if (!d.open) d.showModal();
}

function endSession(): void {
  autoplay = autoplay ? stopAutoplay(autoplay) : null;
  const summary = truthHtml();
  $<HTMLDialogElement>('truth').close();
  $('goodbye-body').innerHTML = summary;
  $('goodbye').hidden = false;
  document.querySelector('main')?.setAttribute('inert', '');
  if (persist) localStorage.removeItem(STORAGE_KEY);
  $('btn-restart').focus();
}

function restartSession(): void {
  session = new GameSession(game, rng, startBalance);
  truth = emptyTruthLog();
  pageStart = Date.now();
  remindersShown = 0;
  lastLdw = 0;
  lastNear = 0;
  displayedBalance = session.balance;
  roundCounter = 0;
  $('history-body').innerHTML = '';
  $('goodbye').hidden = true;
  document.querySelector('main')?.removeAttribute('inert');
  saveSession();
  renderSessionStats();
  renderControls();
  renderTruth();
  setMessage('Sesión nueva con créditos ficticios.');
}

// ------------------------------------------------------------------ autoplay
function autoSettings(): AutoplaySettings {
  return {
    spins: Number($<HTMLSelectElement>('auto-spins').value),
    stopOnAnyWin: $<HTMLInputElement>('auto-win').checked,
    stopOnBonus: $<HTMLInputElement>('auto-bonus').checked,
    stopBelowBalance: Math.max(
      0,
      Math.round(Number($<HTMLInputElement>('auto-low').value || 0) * 1000),
    ),
    lossLimit: Math.max(0, Math.round(Number($<HTMLInputElement>('auto-loss').value || 0) * 1000)),
    singleWinLimit: Math.max(
      0,
      Math.round(Number($<HTMLInputElement>('auto-single').value || 0) * 1000),
    ),
  };
}

async function runAutoplay(): Promise<void> {
  const settings = autoSettings();
  autoplay = startAutoplay(settings);
  renderControls();
  while (autoplay.running) {
    $('auto-status').textContent = `Autoplay: quedan ${autoplay.remaining} giros`;
    renderControls();
    const req: RoundRequest = { bet: bet(), mode: 'spin', boost: boostOn() };
    if (!session.canAfford(req)) {
      autoplay = {
        remaining: autoplay.remaining,
        running: false,
        stopReason: 'Saldo insuficiente',
      };
      break;
    }
    const played = await runRound('spin');
    if (!played || !lastResult) break;
    const current: AutoplayState = autoplay;
    if (!current.running) break; // detenido por el jugador durante la ronda
    autoplay = afterAutoplayRound(current, settings, {
      win: lastResult.totalWin,
      bonus: lastResult.bonus !== null,
      balance: session.balance,
      nextStake: stakeFor(game, req),
      stake: lastResult.stake,
    });
    await wait(150);
  }
  $('auto-status').textContent = `Autoplay detenido: ${autoplay.stopReason ?? ''}`;
  renderControls();
}

// ------------------------------------------------------------------ simulación en el navegador
async function runSimulation(): Promise<void> {
  const btn = $<HTMLButtonElement>('btn-sim');
  const total = Number($<HTMLSelectElement>('sim-spins').value);
  const seed = Number($<HTMLInputElement>('sim-seed').value || 0);
  const simRng = new Xoshiro128ss(seed);
  const stats = emptyStats();
  btn.disabled = true;
  const out = $('sim-stats');
  const t0 = performance.now();
  for (let done = 0; done < total;) {
    const chunk = Math.min(20000, total - done);
    for (let i = 0; i < chunk; i++)
      addRound(stats, playRound(game, simRng, { bet: 100, mode: 'spin', boost: false }));
    done += chunk;
    out.innerHTML = `<dt>Progreso</dt><dd>${((done / total) * 100).toFixed(0)} %</dd>`;
    await new Promise((r) => setTimeout(r, 0));
  }
  const s = summarize(stats);
  const p = (x: number) => `${(x * 100).toFixed(2)} %`;
  const rows: [string, string][] = [
    ['Giros', s.rounds.toLocaleString('es-ES')],
    ['RTP', `${p(s.rtp)} (IC95 ${p(s.rtpCi95[0])}–${p(s.rtpCi95[1])})`],
    ['Objetivo', '96,27 %'],
    ['Hit frequency', p(s.hitFrequency)],
    ['Volatilidad σ', `${s.stdDev.toFixed(2)}×`],
    ['Free Spins', s.fsFrequency ? `1 de ${(1 / s.fsFrequency).toFixed(0)}` : '—'],
    ['Super Free Spins', s.sfsFrequency ? `1 de ${(1 / s.sfsFrequency).toFixed(0)}` : '—'],
    ['Máx. premio', `${s.maxWinX.toFixed(2)}x`],
    ['Tiempo', `${((performance.now() - t0) / 1000).toFixed(1)} s`],
  ];
  out.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  btn.disabled = false;
}

// ------------------------------------------------------------------ tabla de pagos
function symbolIcon(id: string): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) drawSymbol(ctx, id, 0, 0, 64);
  return `<img src="${c.toDataURL()}" width="32" height="32" alt="" />`;
}

function buildPaytable(): void {
  const b = bet();
  const rows = Object.entries(GAME_CONFIG.paytable)
    .map(([id, pays]) => {
      const cell = (n: number) => {
        const cx = pays[n] ?? 0;
        return `<td>${(cx / 100).toFixed(2)}x<br><small>${formatCredits((cx * b) / 100)}</small></td>`;
      };
      return `<tr><td>${symbolIcon(id)}${NAMES.get(id) ?? id}</td>${cell(3)}${cell(4)}${cell(5)}</tr>`;
    })
    .join('');
  const prizes = GAME_CONFIG.baseInstantPrizes.map((p) => `${p.value / 100}x`).join(', ');
  const lines = GAME_CONFIG.paylines
    .map(
      (l, i) =>
        `<div><div class="mini" aria-hidden="true">${Array.from({ length: 25 }, (_, k) => {
          const row = Math.floor(k / 5);
          const reel = k % 5;
          return `<span class="${l[reel] === row ? 'on' : ''}"></span>`;
        }).join(
          '',
        )}</div><div class="mini-label">Línea ${i + 1}: ${l.map((r) => r + 1).join('-')}</div></div>`,
    )
    .join('');
  const tag = '<span class="tag assumed">ASUMIDO</span>';
  $('paytable-body').innerHTML = `
    <p>Pagos por línea en múltiplos de la apuesta total (apuesta actual: ${formatCredits(b)}). Se pagan las 50 líneas, de izquierda a derecha, mínimo 3 símbolos; en cada línea solo la combinación más alta. ${tag}</p>
    <table class="pay-table"><thead><tr><th>Símbolo</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Símbolos especiales</h3>
    <ul>
      <li>${symbolIcon('void')} <strong>Agujero negro (comodín)</strong>: sustituye a todos los símbolos de pago.</li>
      <li>${symbolIcon('nebula')} <strong>Nebulosa (misterio)</strong>: tras parar, todas las nebulosas revelan el mismo símbolo (de pago, comodín o moneda). ${tag}</li>
      <li>${symbolIcon('comet:300')} <strong>Moneda estelar</strong>: muestra su valor dentro de la celda (${prizes} la apuesta). En el juego base solo se cobra si aparece un Colector. ${tag}</li>
      <li>${symbolIcon('collector')} <strong>Colector orbital</strong> (rodillo 5): recoge el valor de todas las monedas visibles y concede un <strong>respin gratis</strong> (encadenable hasta ${GAME_CONFIG.collect.maxRespins}). ${tag}</li>
      <li>${symbolIcon('multi:5')} <strong>Multi</strong> (x${GAME_CONFIG.collect.multiValues.map((m) => m.value).join(', x')}): multiplica el valor de todas las monedas visibles; si hay varios, se suman. ${tag}</li>
      <li>${symbolIcon('beacon')} <strong>Baliza</strong>: 3 en cualquier lugar activan Free Spins.</li>
      <li>${symbolIcon('beaconPrime')} <strong>Baliza prima</strong>: 2 balizas + 1 prima activan Super Free Spins.</li>
      <li>${symbolIcon('dust')} <strong>Polvo cósmico</strong>: bloqueador sin premio. ${tag}</li>
    </ul>
    <h3>Free Spins y Super Free Spins</h3>
    <ul>
      <li>Empiezan con los rodillos 2 y 4 cubiertos de nebulosas.</li>
      <li>Durante el bonus las monedas se cobran solas en cada tirada: valor × Multi × multiplicador del bonus. ${tag}</li>
      <li>Tras cada tirada las nebulosas bajan una fila y el multiplicador sube +${GAME_CONFIG.bonus.FS.multiplierStep}. Free Spins empiezan en x${GAME_CONFIG.bonus.FS.startMultiplier}; Super Free Spins en x${GAME_CONFIG.bonus.SFS.startMultiplier}. ${tag}</li>
      <li>Cada baliza visible alarga ${GAME_CONFIG.bonus.FS.retriggerExtend} filas las nebulosas de su rodillo. El bonus termina cuando no quedan nebulosas. ${tag}</li>
      <li>Compra: Free Spins ${GAME_CONFIG.buyCost.FS}x la apuesta; Super Free Spins ${GAME_CONFIG.buyCost.SFS}x.</li>
      <li>Apuesta Boost: coste ×${GAME_CONFIG.bet.boostCostPercent / 100}, más balizas en los rodillos. <span class="tag">PARCIAL</span></li>
      <li>Premio máximo: ${GAME_CONFIG.maxWinX.toLocaleString('es-ES')}x la apuesta por ronda.</li>
    </ul>
    <p>RTP teórico calibrado: 96,27 % ± 0,5 (ver docs/CALIBRATION.md). Volatilidad muy alta.</p>
    <h3>Las 50 líneas</h3>
    <div class="lines-grid">${lines}</div>
    <p class="note">Créditos ficticios. Solo +18. Sin dinero real ni premios reales.</p>`;
}

// ------------------------------------------------------------------ eventos
function bind(): void {
  $('btn-spin').addEventListener('click', () => {
    void runRound('spin');
  });
  const buyMenu = $<HTMLDialogElement>('buy-menu');
  $('btn-buy-menu').addEventListener('click', () => {
    renderControls();
    audio.play('click');
    buyMenu.showModal();
  });
  $('btn-buy-close').addEventListener('click', () => {
    buyMenu.close();
  });
  $('buy-fs').addEventListener('click', () => {
    buyMenu.close();
    void runRound('buyFS');
  });
  $('buy-sfs').addEventListener('click', () => {
    buyMenu.close();
    void runRound('buySFS');
  });
  $('bet-down').addEventListener('click', () => {
    betIndex = stepBet(GAME_CONFIG.bet.levels, betIndex, -1);
    audio.play('click');
    renderControls();
  });
  $('bet-up').addEventListener('click', () => {
    betIndex = stepBet(GAME_CONFIG.bet.levels, betIndex, 1);
    audio.play('click');
    renderControls();
  });
  $('btn-auto').addEventListener('click', () => {
    if (autoplay?.running) {
      autoplay = stopAutoplay(autoplay);
      renderControls();
    } else {
      void runAutoplay();
    }
  });
  $('btn-truth').addEventListener('click', openTruth);
  $('btn-truth-close').addEventListener('click', () => {
    $<HTMLDialogElement>('truth').close();
  });
  $('btn-exit').addEventListener('click', () => {
    openTruth();
    $('btn-exit-confirm').focus();
  });
  $('btn-exit-confirm').addEventListener('click', endSession);
  $('btn-restart').addEventListener('click', restartSession);
  $('reminder-close').addEventListener('click', () => {
    $('reminder').hidden = true;
  });
  $('reminder-truth').addEventListener('click', () => {
    $('reminder').hidden = true;
    openTruth();
  });
  const optRealistic = $<HTMLInputElement>('opt-realistic');
  optRealistic.checked = realistic;
  optRealistic.addEventListener('change', () => {
    realistic = optRealistic.checked;
    localStorage.setItem('nebula-realistic', realistic ? '1' : '0');
  });
  const optLow = $<HTMLInputElement>('opt-lowflash');
  optLow.checked = lowFlash;
  optLow.addEventListener('change', () => {
    lowFlash = optLow.checked;
    localStorage.setItem('nebula-lowflash', lowFlash ? '1' : '0');
    view.setLowFlash(lowFlash);
  });
  const optRem = $<HTMLSelectElement>('opt-reminder');
  if (savedReminderMin > 0) optRem.value = String(savedReminderMin);
  optRem.addEventListener('change', () => {
    const min = Number(optRem.value);
    localStorage.setItem('nebula-reminder-min', String(min));
    reminderMs = min * 60_000;
    remindersShown = Math.floor(playedMs() / reminderMs);
  });
  $('btn-reset').addEventListener('click', () => {
    session.reset();
    displayedBalance = session.balance;
    roundCounter = 0;
    $('history-body').innerHTML = '';
    saveSession();
    renderSessionStats();
    renderControls();
    setMessage(
      'Créditos ficticios reiniciados. El panel de la verdad conserva lo apostado y perdido en la sesión.',
    );
  });
  $('btn-topup').addEventListener('click', () => {
    session.topUp();
    saveSession();
    displayedBalance = busy ? displayedBalance + GAME_CONFIG.bet.topUpAmount : session.balance;
    renderSessionStats();
    renderControls();
    setMessage(`Añadidos ${formatCredits(GAME_CONFIG.bet.topUpAmount)} créditos ficticios.`);
  });
  $('btn-mute').addEventListener('click', () => {
    audio.muted = !audio.muted;
    localStorage.setItem('nebula-muted', audio.muted ? '1' : '0');
    renderControls();
  });
  const betMenu = $<HTMLDialogElement>('bet-menu');
  const betGrid = $('bet-grid');
  GAME_CONFIG.bet.levels.forEach((lv, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bet-opt';
    b.setAttribute('data-testid', 'bet-opt');
    b.dataset.index = String(i);
    b.textContent = formatCredits(lv);
    b.addEventListener('click', () => {
      betIndex = i;
      audio.play('click');
      betMenu.close();
      renderControls();
    });
    betGrid.appendChild(b);
  });
  $('btn-bet-menu').addEventListener('click', () => {
    for (const el of betGrid.querySelectorAll<HTMLButtonElement>('.bet-opt')) {
      const on = Number(el.dataset.index) === betIndex;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
    }
    audio.play('click');
    betMenu.showModal();
  });
  $('btn-bet-close').addEventListener('click', () => {
    betMenu.close();
  });
  $('btn-turbo').addEventListener('click', () => {
    turbo = !turbo;
    localStorage.setItem('nebula-turbo', turbo ? '1' : '0');
    if (!busy) speedFactor = roundSpeed();
    audio.play('click');
    setMessage(turbo ? 'Turbo activado: animaciones más rápidas.' : 'Turbo desactivado.');
    renderControls();
  });
  const menu = $<HTMLDialogElement>('menu');
  $('btn-menu').addEventListener('click', () => {
    renderSessionStats();
    audio.play('click');
    menu.showModal();
  });
  $('btn-menu-close').addEventListener('click', () => {
    menu.close();
  });
  const autoMenu = $<HTMLDialogElement>('auto-menu');
  $('btn-auto-settings').addEventListener('click', () => {
    audio.play('click');
    autoMenu.showModal();
  });
  $('btn-auto-close').addEventListener('click', () => {
    autoMenu.close();
  });
  const dialog = $<HTMLDialogElement>('paytable');
  $('btn-paytable').addEventListener('click', () => {
    buildPaytable();
    dialog.showModal();
  });
  $('btn-paytable-close').addEventListener('click', () => {
    dialog.close();
  });
  $('btn-sim').addEventListener('click', () => {
    void runSimulation();
  });
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    const t = e.target as HTMLElement | null;
    if (t && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'SUMMARY'].includes(t.tagName)) return;
    if (
      dialog.open ||
      buyMenu.open ||
      menu.open ||
      autoMenu.open ||
      betMenu.open ||
      autoplay?.running
    )
      return;
    e.preventDefault();
    void runRound('spin');
  });
}

function applyQuality(choice: string): void {
  const sel = $<HTMLSelectElement>('quality');
  sel.value = ['auto', 'high', 'low'].includes(choice) ? choice : 'auto';
  localStorage.setItem('nebula-quality', sel.value);
  view.setQuality(sel.value === 'low' ? 'low' : 'high');
}

/** Calidad automática: si el giro va por debajo de ~42 fps se pasa a calidad baja. */
function autoQualityCheck(): void {
  if ($<HTMLSelectElement>('quality').value !== 'auto') return;
  if (view.getQuality() === 'high' && view.fps > 0 && view.fps < 42) {
    view.setQuality('low');
    setMessage('Rendimiento bajo: se ha activado la calidad gráfica baja automáticamente.');
  }
}

function init(): void {
  applyQuality(savedQuality);
  $('quality').addEventListener('change', () => {
    applyQuality($<HTMLSelectElement>('quality').value);
  });
  $('dbg-rng').textContent =
    seedParam !== null
      ? `xoshiro128** semilla ${seedParam} (modo prueba)`
      : 'crypto.getRandomValues';
  $('dbg-assumptions').innerHTML = GAME_CONFIG.assumptions
    .map(
      (a) =>
        `<li><span class="tag assumed">ASUMIDO</span> <strong>${a.key}</strong>: ${a.text}</li>`,
    )
    .join('');
  // Rejilla inicial de muestra (decorativa, sin premio): primeras posiciones de las tiras base.
  view.setGrid(GAME_CONFIG.reelSets.base.map((strip) => strip.slice(0, 5)));
  bind();
  view.setLowFlash(lowFlash);
  renderControls();
  renderSessionStats();
  renderTruth();
  if (restored) setMessage(`Sesión recuperada: ${truth.rounds} tiradas, saldo ficticio intacto.`);
  setInterval(() => {
    $('ts-time').textContent = formatDuration(playedMs());
    checkReminder();
  }, 1000);
  const flush = (): void => {
    saveSession();
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
}

init();
