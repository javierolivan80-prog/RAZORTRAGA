/**
 * Galería de animaciones: ejecuta cada animación por separado, las veces que se quiera.
 * Cada botón dispara el MISMO evento de presentación / la misma función de la vista que usa el juego
 * (`view.spin`, `view.fx.*`, `view.celebrate`…): ningún botón reproduce un efecto "falso".
 */
import { GAME_CONFIG } from '../config/game.ts';
import { ReelView, REELS, type ReelPlan } from './reels.ts';

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- conversión tipada de getElementById
const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Falta #${id}`);
  return el as T;
};

const params = new URLSearchParams(location.search);
let reduced = params.get('motion') === 'reduce';
const symbolIds = GAME_CONFIG.symbols.map((s) => s.id);
const strips = GAME_CONFIG.reelSets.base;

const view = await ReelView.create($<HTMLCanvasElement>('reels'), () => reduced, symbolIds);
view.setGrid(strips.map((s) => s.slice(0, 5)));

const status = $('gallery-status');
let runs = 0;
const log: string[] = [];
function setStatus(text: string): void {
  status.textContent = text;
  status.dataset['runs'] = String(runs);
}

function randomPlans(): ReelPlan[] {
  return strips.map((strip) => {
    // Aleatoriedad solo de demostración visual; el juego usa las paradas del motor.
    const stop = Math.floor(Math.random() * strip.length);
    const final = Array.from({ length: 5 }, (_, f) => strip[(stop + f) % strip.length] ?? 'dust');
    return { strip, stop, final };
  });
}

view.bus.on('reelStop', (e) => {
  log.push(`stop:${e.reel}`);
});
view.bus.on('anticipation', (e) => {
  log.push(`anticipation:${e.reel}`);
});
view.bus.on('reelAccelerated', (e) => {
  log.push(`accel:${e.reel}`);
});

const events: string[] = [];
for (const t of [
  'revealCell',
  'coinHop',
  'coinValue',
  'multiCharge',
  'multiApply',
  'collectStart',
  'collectHit',
  'collectDone',
  'respin',
  'stackAnticipate',
  'stackRecharge',
  'suspenseStart',
  'suspenseBeat',
  'revealSlam',
  'stackLand',
  'stackExtend',
  'multiplierUp',
  'symbolsExit',
  'bonusTitleLand',
  'bonusLine',
  'bonusBoom',
  'countDone',
] as const) {
  view.bus.on(t, () => {
    events.push(t);
  });
}

let lastPlans: ReelPlan[] = [];

async function playSpin(
  name: string,
  plans = randomPlans(),
  anticipate: readonly number[] = [],
): Promise<void> {
  lastPlans = plans;
  log.length = 0;
  setStatus(`${name}: en curso`);
  await view.spin(plans, { anticipate });
  runs++;
  setStatus(`${name}: terminado`);
}

interface Entry {
  id: string;
  label: string;
  group: 'group-reels' | 'group-fx' | 'group-seq' | 'group-sym' | 'group-bonus';
  run: () => Promise<void> | void;
}

const C = 500;
const SHOWCASE = [
  'planet',
  'moon',
  'rocket',
  'star',
  'shard',
  'gear',
  'antenna',
  'capsule',
  'void',
  'beacon',
  'beaconPrime',
  'comet',
  'comet:500',
  'collector',
  'multi:5',
  'nebula',
  'dust',
];
const showcaseGrid = (): string[][] =>
  Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (_, f) => SHOWCASE[(r * 5 + f) % SHOWCASE.length] ?? 'dust'),
  );

async function symbolWin(name: string, ids: readonly string[], exit = false): Promise<void> {
  view.setGrid(showcaseGrid());
  const g = view.grid;
  const cells: { reel: number; row: number; id: string }[] = [];
  for (const [reel, col] of g.entries()) {
    for (const [row, id] of col.entries()) if (ids.includes(id)) cells.push({ reel, row, id });
  }
  view.playWin(cells);
  await view.anim.wait(exit ? 1.4 : 2.6).done;
  if (exit) await view.exitWin();
  view.clearWin();
  view.setGrid(showcaseGrid());
  runs++;
  setStatus(`${name}: terminado (${cells.length} símbolos)`);
}
let multiplier = 2;
const DEMO_COINS = [
  { reel: 0, row: 0, cx: 100 },
  { reel: 1, row: 2, cx: 200 },
  { reel: 2, row: 4, cx: 300 },
  { reel: 3, row: 1, cx: 500 },
  { reel: 1, row: 4, cx: 1000 },
  { reel: 0, row: 3, cx: 2000 },
];
const DEMO_COLLECTOR = { reel: 4, row: 2 };
const DEMO_MULTI = { reel: 2, row: 1, value: 3 };
const fmtX = (cx: number): string => `x${cx / 100}`;

/** Prepara una rejilla de demostración con monedas (y opcionalmente Multi y Colector). */
function coinBoard(withMulti: boolean, withCollector: boolean): void {
  view.clearWin();
  view.setLabels([]);
  view.setGrid(Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 'dust')));
  for (const c of DEMO_COINS) {
    const col = view.grid[c.reel];
    if (col) col[c.row] = 'comet';
  }
  if (withMulti) {
    const col = view.grid[DEMO_MULTI.reel];
    if (col) col[DEMO_MULTI.row] = `multi:${DEMO_MULTI.value}`;
  }
  if (withCollector) {
    const col = view.grid[DEMO_COLLECTOR.reel];
    if (col) col[DEMO_COLLECTOR.row] = 'collector';
  }
  view.setGrid(view.grid);
}

async function coinFeature(name: string, multi: boolean, collect: boolean): Promise<void> {
  coinBoard(multi, collect);
  await view.seq.coinValues(DEMO_COINS);
  const factor = multi ? DEMO_MULTI.value : 1;
  if (multi) await view.seq.multiplyCoins([DEMO_MULTI], DEMO_COINS, factor);
  const coins = DEMO_COINS.map((c) => ({ ...c, cx: c.cx * factor }));
  if (collect) {
    await view.seq.collectCoins(DEMO_COLLECTOR, coins, fmtX);
    const total = coins.reduce((a, c) => a + c.cx, 0);
    view.setLabels([{ ...DEMO_COLLECTOR, text: fmtX(total) }]);
  }
  runs++;
  setStatus(`${name}: terminado`);
}

const entries: Entry[] = [
  {
    id: 'reel-spin',
    label: 'Giro completo (5 rodillos)',
    group: 'group-reels',
    run: () => playSpin('reel-spin'),
  },
  {
    id: 'reel-stop-individual',
    label: 'Parada individual (impacto por rodillo)',
    group: 'group-reels',
    run: async () => {
      await playSpin('reel-stop-individual');
      setStatus(
        `reel-stop-individual: terminado · ${log.filter((l) => l.startsWith('stop')).length} impactos`,
      );
    },
  },
  {
    id: 'reel-anticipation',
    label: 'Anticipación: 2 balizas, los últimos rodillos tardan más',
    group: 'group-reels',
    run: async () => {
      const plans = randomPlans().map((p, r) => ({
        ...p,
        final: p.final.map((id, f) =>
          (r === 0 && f === 1) || (r === 2 && f === 3) ? 'beacon' : id,
        ),
      }));
      await playSpin('reel-anticipation', plans, [3, 4]);
    },
  },
  {
    id: 'reel-skip',
    label: 'Parada rápida (acelerar)',
    group: 'group-reels',
    run: async () => {
      const p = playSpin('reel-skip');
      await new Promise((r) => setTimeout(r, 700));
      view.skipSpin();
      await p;
    },
  },
  {
    id: 'bonus-intro',
    label: 'Activación: Free Spins',
    group: 'group-bonus',
    run: async () => {
      await view.seq.bonusIntro({
        kicker: '¡BONUS ACTIVADO!',
        title: 'FREE SPINS',
        lines: [
          'MULTIPLICADOR INICIAL  x2',
          '+2 EN CADA TIRADA',
          'LAS NEBULOSAS BAJAN UNA FILA POR TIRADA',
        ],
        accent: 0xe056fd,
      });
      runs++;
      setStatus('bonus-intro: terminado');
    },
  },
  {
    id: 'bonus-intro-super',
    label: 'Activación: Super Free Spins (compra)',
    group: 'group-bonus',
    run: async () => {
      await view.seq.bonusIntro({
        kicker: 'BONUS COMPRADO',
        title: 'SUPER FREE SPINS',
        lines: ['MULTIPLICADOR INICIAL  x10', '+2 EN CADA TIRADA'],
        accent: 0xff4fa3,
      });
      runs++;
      setStatus('bonus-intro-super: terminado');
    },
  },
  {
    id: 'bonus-hud',
    label: 'Modo bonus: tirada + multiplicador',
    group: 'group-bonus',
    run: async () => {
      view.setBonusMode(0xe056fd);
      view.setMultiplierBadge(2);
      for (let i = 1; i <= 3; i++) {
        view.setSpinBadge(`TIRADA ${i}`);
        await view.anim.wait(0.7).done;
        if (i < 3) await view.seq.punchMultiplier(2 + i * 2);
      }
      view.setSpinBadge(null);
      view.setMultiplierBadge(null);
      view.setBonusMode(null);
      runs++;
      setStatus('bonus-hud: terminado');
    },
  },
  {
    id: 'bonus-outro',
    label: 'Cierre del bonus: total',
    group: 'group-bonus',
    run: async () => {
      await view.seq.bonusOutro({
        title: 'TOTAL FREE SPINS',
        total: 1234.5,
        format: (x) => x.toFixed(2).replace('.', ','),
        detail: '8 TIRADAS · MULTIPLICADOR FINAL x16',
        accent: 0xe056fd,
        celebrate: true,
      });
      runs++;
      setStatus('bonus-outro: terminado');
    },
  },
  {
    id: 'sym-showcase',
    label: 'Todos los símbolos en reposo (respiración)',
    group: 'group-sym',
    run: async () => {
      view.setGrid(showcaseGrid());
      await view.anim.wait(1.5).done;
      runs++;
      setStatus('sym-showcase: terminado');
    },
  },
  {
    id: 'sym-win-normal',
    label: 'Premio: símbolos normales',
    group: 'group-sym',
    run: () =>
      symbolWin('sym-win-normal', [
        'planet',
        'moon',
        'rocket',
        'star',
        'shard',
        'gear',
        'antenna',
        'capsule',
      ]),
  },
  {
    id: 'sym-win-wild',
    label: 'Premio: Wild (vacío)',
    group: 'group-sym',
    run: () => symbolWin('sym-win-wild', ['void']),
  },
  {
    id: 'sym-win-scatter',
    label: 'Premio: Scatter (balizas)',
    group: 'group-sym',
    run: () => symbolWin('sym-win-scatter', ['beacon', 'beaconPrime']),
  },
  {
    id: 'sym-win-special',
    label: 'Premio: cometa y nebulosa',
    group: 'group-sym',
    run: () => symbolWin('sym-win-special', ['comet', 'nebula']),
  },
  {
    id: 'sym-exit',
    label: 'Desaparición de símbolos premiados',
    group: 'group-sym',
    run: () => symbolWin('sym-exit', ['star', 'planet', 'void', 'comet'], true),
  },
  {
    id: 'seq-reveal',
    label: 'Revelado de nebulosas (voltea una a una)',
    group: 'group-seq',
    run: async () => {
      const cells: [number, number][] = [
        [0, 1],
        [1, 2],
        [2, 0],
        [3, 3],
        [4, 4],
      ];
      for (const [r, f] of cells) {
        const col = view.grid[r];
        if (col) col[f] = 'nebula';
      }
      const final = view.grid.map((c) => [...c]);
      const symbol = ['star', 'planet', 'rocket', 'comet'][Math.floor(Math.random() * 4)] ?? 'star';
      for (const [r, f] of cells) {
        const col = final[r];
        if (col) col[f] = symbol;
      }
      view.setGrid(view.grid);
      await view.seq.mysterySuspense(cells, true);
      await view.seq.revealMystery(cells, symbol, final, true);
      runs++;
      setStatus('seq-reveal: terminado');
    },
  },
  {
    id: 'seq-coinhops',
    label: 'Monedas que saltan (1, 2, 3…)',
    group: 'group-seq',
    run: async () => {
      const cells: [number, number][] = [
        [0, 0],
        [1, 2],
        [2, 4],
        [3, 1],
        [4, 3],
      ];
      for (const [r, f] of cells) {
        const col = view.grid[r];
        if (col) col[f] = 'comet';
      }
      view.setGrid(view.grid);
      await view.seq.coinHops(cells);
      runs++;
      setStatus('seq-coinhops: terminado');
    },
  },
  {
    id: 'seq-coins',
    label: 'Monedas con valor (x1, x2, x3…)',
    group: 'group-seq',
    run: async () => coinFeature('seq-coins', false, false),
  },
  {
    id: 'seq-multi',
    label: 'Multi x3 sobre las monedas',
    group: 'group-seq',
    run: async () => coinFeature('seq-multi', true, false),
  },
  {
    id: 'seq-collect',
    label: 'Colector recoge las monedas',
    group: 'group-seq',
    run: async () => coinFeature('seq-collect', false, true),
  },
  {
    id: 'seq-collect-multi',
    label: 'Multi + Colector (completo)',
    group: 'group-seq',
    run: async () => coinFeature('seq-collect-multi', true, true),
  },
  {
    id: 'seq-respin',
    label: 'Cartel de respin',
    group: 'group-seq',
    run: async () => {
      await view.seq.respinCard(1);
      runs++;
      setStatus('seq-respin: terminado');
    },
  },
  {
    id: 'seq-descend',
    label: 'Caída de pilas (Free Spins)',
    group: 'group-seq',
    run: async () => {
      const before = [
        { reel: 1, top: 0, bottom: 4 },
        { reel: 3, top: 0, bottom: 4 },
      ];
      const after = [
        { reel: 1, top: 1, bottom: 5 },
        { reel: 3, top: 1, bottom: 5 },
      ];
      view.setLabels([]);
      view.setGrid(showcaseGrid());
      view.setStacks(before);
      await view.seq.descendStacks(before, after, {
        symbol: 'star',
        uncover: (r, f) => ['moon', 'gear', 'shard', 'capsule'][(r + f) % 4],
      });
      view.setStacks([]);
      runs++;
      setStatus('seq-descend: terminado');
    },
  },
  {
    id: 'seq-fs-spin',
    label: 'Tirada de Free Spins completa (recarga → caída → suspense → revelado)',
    group: 'group-seq',
    run: async () => {
      const before = [
        { reel: 1, top: 0, bottom: 4 },
        { reel: 3, top: 1, bottom: 4 },
      ];
      const after = [
        { reel: 1, top: 1, bottom: 5 },
        { reel: 3, top: 2, bottom: 5 },
      ];
      view.setLabels([]);
      view.setGrid(
        view.grid.map((c, r) =>
          c.map((_, f) => ['moon', 'gear', 'shard', 'capsule'][(r + f) % 4] ?? 'gear'),
        ),
      );
      view.setStacks(before, 'rocket');
      await view.seq.rechargeStacks();
      await view.seq.descendStacks(before, after, {
        symbol: 'nebula',
        uncover: (r, f) => ['moon', 'gear', 'shard', 'capsule'][(r + f) % 4],
      });
      const cells: [number, number][] = [];
      for (const st of after)
        for (let f = Math.max(0, st.top); f <= Math.min(4, st.bottom); f++)
          cells.push([st.reel, f]);
      const final = view.grid.map((c) => [...c]);
      for (const [r, f] of cells) {
        const col = final[r];
        if (col) col[f] = 'void';
      }
      await view.seq.mysterySuspense(cells, true);
      await view.seq.revealMystery(cells, 'void', final, true);
      runs++;
      setStatus('seq-fs-spin: terminado');
    },
  },
  {
    id: 'seq-extend',
    label: 'Pilas que se alargan (baliza)',
    group: 'group-seq',
    run: async () => {
      const before = [{ reel: 1, top: 1, bottom: 5 }];
      const after = [{ reel: 1, top: 2, bottom: 8 }];
      view.setStacks(before);
      await view.seq.descendStacks(before, after, { symbol: 'nebula', uncover: () => 'dust' });
      view.setStacks([]);
      runs++;
      setStatus('seq-extend: terminado');
    },
  },
  {
    id: 'seq-multiplier',
    label: 'Sube el multiplicador',
    group: 'group-seq',
    run: async () => {
      multiplier += 2;
      view.setMultiplierBadge(multiplier - 2);
      await view.seq.punchMultiplier(multiplier);
      runs++;
      setStatus('seq-multiplier: terminado');
    },
  },
  {
    id: 'fx-particles',
    label: 'Partículas',
    group: 'group-fx',
    run: () => {
      view.fx.burst({
        x: C,
        y: C,
        count: 60,
        colors: [0xffd32a, 0x48dbfb, 0xe056fd],
        kind: 'spark',
        speed: [150, 600],
        life: [0.6, 1.3],
        gravity: 300,
        drag: 1,
      });
      runs++;
      setStatus('fx-particles: terminado');
    },
  },
  {
    id: 'fx-flash',
    label: 'Destello',
    group: 'group-fx',
    run: () => {
      view.flash();
      runs++;
      setStatus('fx-flash: terminado');
    },
  },
  {
    id: 'fx-glow',
    label: 'Brillo',
    group: 'group-fx',
    run: () => {
      view.fx.glow(C, C, 520, 0xffd32a, 1.1);
      runs++;
      setStatus('fx-glow: terminado');
    },
  },
  {
    id: 'fx-shockwave',
    label: 'Onda expansiva',
    group: 'group-fx',
    run: () => {
      view.fx.shockwave(C, C, 0x48dbfb, 1100, 0.9);
      runs++;
      setStatus('fx-shockwave: terminado');
    },
  },
  {
    id: 'fx-lightburst',
    label: 'Ráfaga de luz',
    group: 'group-fx',
    run: () => {
      view.fx.lightBurst(C, C, 0xfff3a0, 900, 1.1);
      runs++;
      setStatus('fx-lightburst: terminado');
    },
  },
  {
    id: 'fx-shake',
    label: 'Temblor controlado',
    group: 'group-fx',
    run: () => {
      view.shake(14);
      runs++;
      setStatus('fx-shake: terminado');
    },
  },
  {
    id: 'fx-coinrain',
    label: 'Lluvia de monedas',
    group: 'group-fx',
    run: () => {
      view.celebrate(3, true);
      runs++;
      setStatus('fx-coinrain: terminado');
    },
  },
];

for (const e of entries) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = e.label;
  b.dataset['testid'] = `g-${e.id}`;
  b.setAttribute('data-testid', `g-${e.id}`);
  b.addEventListener('click', () => {
    void (async () => {
      try {
        await e.run();
      } catch (err) {
        setStatus(`${e.id}: ERROR ${String(err)}`);
        throw err;
      }
    })();
  });
  $(e.group).append(b);
}

$<HTMLSelectElement>('g-quality').addEventListener('change', (ev) => {
  view.setQuality((ev.target as HTMLSelectElement).value === 'low' ? 'low' : 'high');
});
$<HTMLSelectElement>('g-speed').addEventListener('change', (ev) => {
  view.setTimeScale(Number((ev.target as HTMLSelectElement).value));
});
$<HTMLInputElement>('g-reduced').addEventListener('change', (ev) => {
  reduced = (ev.target as HTMLInputElement).checked;
});
if (params.get('quality') === 'low') {
  view.setQuality('low');
  $<HTMLSelectElement>('g-quality').value = 'low';
}

setInterval(() => {
  $('gallery-fps').textContent = `fps: ${view.fps > 0 ? view.fps.toFixed(0) : '—'}`;
}, 500);

/** Gancho de pruebas (solo lectura del estado; no decide nada). */
Object.assign(globalThis, {
  __gallery: {
    visible: () => view.visibleSymbols(),
    plans: () => lastPlans.map((p) => p.final),
    log: () => [...log],
    events: () => [...events],
    winActors: () => view.winActorCount,
    fxActive: () => view.fx.activeCount,
    animActive: () => view.anim.activeCount,
    reels: REELS,
    freeze: () => {
      view.freezeTime();
    },
    advance: (dt: number) => {
      view.advance(dt);
    },
  },
});
