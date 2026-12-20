/**
 * Vista PixiJS (WebGL) de la rejilla 5×5. Solo presenta el `RoundResult` ya calculado por el motor:
 * los rodillos giran con física analítica (`ReelMotion`) y aterrizan EXACTAMENTE en las paradas del motor.
 * Mundo lógico 1000×1000, escalado al tamaño del canvas; tiempo por delta time (ticker de Pixi).
 */
import {
  Application,
  BlurFilter,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
  TilingSprite,
} from 'pixi.js';
import type { MysteryStack } from '../engine/types.ts';
import { Animator } from './anim/animator.ts';
import { DEFAULT_ANIM_CONFIG, type AnimConfig, type Quality } from './anim/config.ts';
import { EventBus } from './anim/events.ts';
import { ReelMotion, symbolAt } from './anim/reelMotion.ts';
import { FxSystem } from './fx/fx.ts';
import { createFxTextures, type FxTextures } from './fx/textures.ts';
import { drawSymbol, symbolColor } from './symbols.ts';

import { CELL, REELS, ROWS, TEX_PX, WORLD } from './anim/layout.ts';
import { Sequences } from './sequences.ts';
import { idlePose, landScale, winPose } from './anim/symbolMotion.ts';
import { quadIn, backOut } from './anim/easing.ts';

export { REELS, ROWS, WORLD };
const POOL = ROWS + 3;

const hex = (css: string | undefined): number => Number.parseInt((css ?? '#ffffff').slice(1), 16);

/** Plan de giro de un rodillo: tira real del motor, parada y ventana final visible. */
export interface ReelPlan {
  readonly strip: readonly string[];
  readonly stop: number;
  /** Símbolos que se mostrarán al terminar (5). Debe coincidir con la tira en `stop`, salvo capas. */
  readonly final: readonly string[];
}

export interface SpinOptions {
  /** Sin animación (movimiento reducido): coloca el resultado y emite los mismos eventos. */
  instant?: boolean;
  /**
   * Rodillos con anticipación (2 dispersores ya a la vista): giran más tiempo, con marco luminoso.
   * Solo presentación: el resultado (`plan.final`) no cambia.
   */
  anticipate?: readonly number[];
}

/** Segundos extra de giro por cada rodillo en anticipación (acumulativo). */
export const ANTICIPATION_EXTRA = 1.1;

interface ReelRuntime {
  motion: ReelMotion;
  plan: ReelPlan;
  old: readonly string[];
  start: number;
  accelerated: boolean;
  stopped: boolean;
  done: boolean;
}

interface Column {
  root: Container;
  holder: Container;
  sprites: Sprite[];
  streak: TilingSprite;
  blur: BlurFilter;
  mask: Graphics;
}

export class ReelView {
  readonly bus = new EventBus();
  readonly anim = new Animator();
  readonly fx: FxSystem;
  /** Solo para la depuración. */
  fps = 0;
  grid: string[][] = Array.from({ length: REELS }, () =>
    Array.from({ length: ROWS }, () => 'dust'),
  );

  private readonly world = new Container();
  private readonly cols: Column[] = [];
  private readonly textures = new Map<string, Texture>();
  private readonly fxTex: FxTextures;
  readonly stackLayer = new Container();
  /** Capa para secuencias (ruletas, volteos…): sobre los rodillos, bajo las partículas. */
  readonly effectLayer = new Container();
  readonly seq: Sequences;
  private readonly bonusTint = new Graphics();
  private readonly spinBadge = new Container();
  private readonly spinBadgeText: Text;
  private readonly stackBack = new Graphics();
  /** Capa de símbolos "actores" con animación de premio (sobre el oscurecido de no premiados). */
  readonly actorLayer = new Container();
  private actors: {
    sprite: Sprite;
    glow: Sprite;
    reel: number;
    row: number;
    id: string;
    t0: number;
    phase: number;
    sparkTick: number;
  }[] = [];
  private hiddenCells: { reel: number; row: number; id: string }[] = [];
  private readonly landT: number[] = new Array<number>(REELS).fill(9);
  private stackTiles: { sprite: Sprite; reel: number; row: number }[] = [];
  private readonly badge = new Container();
  private readonly badgeText: Text;
  private readonly overlay = new Graphics();
  private readonly hud = new Container();
  private readonly meterBar = new Graphics();
  private readonly meterText: Text;
  private readonly bannerBg = new Graphics();
  private readonly bannerTitle: Text;
  private readonly bannerSub: Text;
  private readonly labelPool: Text[] = [];

  private quality: Quality = 'high';
  private timeScale = 1;
  private clock = 0;
  private runtimes: (ReelRuntime | null)[] = new Array<ReelRuntime | null>(REELS).fill(null);
  private spinResolve: (() => void) | null = null;
  private stacks: MysteryStack[] = [];
  private winCells: Set<string> | null = null;
  private highlight: { cells: [number, number][]; color: number } | null = null;
  private labels: { reel: number; row: number; text: string }[] = [];
  private meter: { text: string; tier: string } | null = null;
  private shakeAmp = 0;
  private zoom = 0;
  private pulse = 0;
  private overlayDirty = true;

  private constructor(
    readonly app: Application,
    private readonly canvas: HTMLCanvasElement,
    private readonly reducedMotion: () => boolean,
    private readonly cfg: AnimConfig,
  ) {
    this.fxTex = createFxTextures();
    this.seq = new Sequences(this);
    this.fx = new FxSystem(this.fxTex, this.anim, () => this.cfg.quality[this.quality], {
      w: WORLD,
      h: WORLD,
    });
    const style = {
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '800' as const,
      fill: 0xffd32a,
      stroke: { color: 0x000000, width: 8 },
    };
    this.meterText = new Text({ text: '', style: { ...style, fontSize: 56 } });
    this.meterText.anchor.set(0.5);
    this.bannerTitle = new Text({ text: '', style: { ...style, fontSize: 80 } });
    this.bannerTitle.anchor.set(0.5);
    this.bannerSub = new Text({
      text: '',
      style: { ...style, fontSize: 44, fill: 0xffffff, stroke: { color: 0x000000, width: 6 } },
    });
    this.bannerSub.anchor.set(0.5);
    this.badgeText = new Text({ text: '', style: { ...style, fontSize: 52 } });
    this.badgeText.anchor.set(0.5);
    this.spinBadgeText = new Text({ text: '', style: { ...style, fontSize: 40 } });
    this.spinBadgeText.anchor.set(0.5);
  }

  static async create(
    canvas: HTMLCanvasElement,
    reducedMotion: () => boolean,
    symbolIds: readonly string[],
    cfg: AnimConfig = DEFAULT_ANIM_CONFIG,
  ): Promise<ReelView> {
    const app = new Application();
    await app.init({
      canvas,
      width: 500,
      height: 500,
      backgroundColor: 0x0b0f24,
      antialias: true,
      resolution: Math.min(2, globalThis.devicePixelRatio || 1),
      autoDensity: false,
      preference: 'webgl',
    });
    // El lienzo es decorativo (la información accesible está en el DOM): se retira el botón táctil de Pixi.
    app.renderer.accessibility.destroy();
    const v = new ReelView(app, canvas, reducedMotion, cfg);
    v.build(symbolIds);
    return v;
  }

  // ---------------------------------------------------------------- construcción
  private build(symbolIds: readonly string[]): void {
    for (const id of new Set([...symbolIds, 'dust', 'nebula'])) this.makeTexture(id);
    const { app, world } = this;
    app.stage.addChild(world);

    const bg = new Graphics().rect(0, 0, WORLD, WORLD).fill(0x0b0f24);
    world.addChild(bg);
    for (let r = 0; r < REELS; r++) {
      const root = new Container();
      root.x = r * CELL;
      const lane = new Graphics().rect(0, 0, CELL, WORLD).fill(r % 2 ? 0x121a3a : 0x0f1631);
      const mask = new Graphics().rect(0, 0, CELL, WORLD).fill(0xffffff);
      const streak = new TilingSprite({ texture: this.fxTex.streak, width: CELL, height: WORLD });
      streak.tileScale.set(1, 1.2);
      streak.alpha = 0;
      streak.blendMode = 'add';
      const holder = new Container();
      const blur = new BlurFilter({ strengthX: 0, strengthY: 0, quality: 2 });
      const sprites: Sprite[] = [];
      for (let k = 0; k < POOL; k++) {
        const s = new Sprite(this.tex('dust'));
        s.anchor.set(0.5);
        s.x = CELL / 2;
        s.visible = false;
        sprites.push(s);
        holder.addChild(s);
      }
      root.addChild(lane, holder, streak, mask);
      root.mask = mask;
      world.addChild(root);
      this.cols.push({ root, holder, sprites, streak, blur, mask });
    }
    const vignette = new Sprite(this.fxTex.vignette);
    vignette.width = WORLD;
    vignette.height = WORLD;
    const stackMask = new Graphics().rect(0, 0, WORLD, WORLD).fill(0xffffff);
    this.stackLayer.mask = stackMask;
    this.stackLayer.addChild(this.stackBack);
    this.bonusTint.rect(0, 0, WORLD, WORLD).fill(0xffffff);
    this.bonusTint.alpha = 0;
    this.bonusTint.blendMode = 'add';
    world.addChild(
      this.bonusTint,
      this.stackLayer,
      stackMask,
      vignette,
      this.anticipationFrame,
      this.overlay,
      this.actorLayer,
      this.effectLayer,
      this.fx.layer,
      this.hud,
    );
    const disc = new Graphics().circle(0, 0, 62).fill({ color: 0x2a0f55, alpha: 0.92 });
    disc.circle(0, 0, 62).stroke({ width: 6, color: 0xe056fd });
    this.badge.addChild(disc, this.badgeText);
    this.badge.position.set(WORLD - 90, 60);
    this.badge.visible = false;
    this.hud.addChild(this.badge);
    const sb = new Graphics()
      .roundRect(-115, -34, 230, 68, 16)
      .fill({ color: 0x2a0f55, alpha: 0.92 })
      .roundRect(-115, -34, 230, 68, 16)
      .stroke({ width: 5, color: 0xffd32a });
    this.spinBadge.addChild(sb, this.spinBadgeText);
    this.spinBadge.position.set(135, 60);
    this.spinBadge.visible = false;
    this.hud.addChild(this.spinBadge);
    this.hud.addChild(
      this.meterBar,
      this.meterText,
      this.bannerBg,
      this.bannerTitle,
      this.bannerSub,
    );
    this.meterText.position.set(WORLD / 2, 60);
    this.bannerTitle.position.set(WORLD / 2, 440);
    this.bannerSub.position.set(WORLD / 2, 550);
    this.hud.eventMode = 'none';

    this.bus.on('reelStop', (e) => {
      this.landT[e.reel] = 0;
      // Impacto del rodillo: polvo estelar + microtemblor (solo presentación).
      if (this.reducedMotion()) return;
      const x = e.reel * CELL + CELL / 2;
      this.fx.burst({
        x,
        y: WORLD - 10,
        count: 14,
        colors: [0x8fa8ff, 0xffffff],
        speed: [80, 260],
        angle: -Math.PI / 2,
        spread: 2.4,
        life: [0.25, 0.55],
        size: [0.12, 0.28],
        gravity: 260,
      });
      this.shake(2.5);
    });

    this.resize();
    new ResizeObserver(() => {
      this.resize();
    }).observe(this.canvas);
    app.ticker.add((t) => {
      this.update(Math.min(0.05, t.deltaMS / 1000));
    });
    this.renderAll();
  }

  private makeTexture(id: string): Texture {
    const c = document.createElement('canvas');
    c.width = TEX_PX;
    c.height = TEX_PX;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    drawSymbol(ctx, id, 0, 0, TEX_PX);
    const t = Texture.from(c);
    this.textures.set(id, t);
    return t;
  }

  /** Textura de un símbolo; los ids con valor ('comet:300', 'multi:5') se generan bajo demanda. */
  private tex(id: string): Texture {
    if (!id) return this.textures.get('dust') ?? Texture.EMPTY;
    return this.textures.get(id) ?? this.makeTexture(id);
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(200, Math.floor(rect.width || 500));
    // Calidad baja (o equipos lentos, vía calidad automática): resolución 1× = hasta 4× menos píxeles.
    const dpr = Math.min(this.quality === 'low' ? 1 : 2, globalThis.devicePixelRatio || 1);
    this.app.renderer.resize(size, size, dpr);
    this.world.scale.set(size / WORLD);
    this.overlayDirty = true;
  }

  // ---------------------------------------------------------------- ajustes
  setQuality(q: Quality): void {
    const changed = q !== this.quality;
    this.quality = q;
    if (q === 'low') for (const c of this.cols) c.holder.filters = null;
    if (changed) this.resize();
  }

  getQuality(): Quality {
    return this.quality;
  }

  /** Velocidad global de las animaciones (1 = normal, 2 = rápido). */
  setTimeScale(s: number): void {
    this.timeScale = Math.max(0.05, s);
    this.anim.timeScale = this.timeScale;
  }

  // ---------------------------------------------------------------- bucle
  private update(rawDt: number): void {
    const dt = rawDt * this.timeScale;
    if (this.runtimes.some(Boolean)) this.fps = this.fps * 0.9 + (1 / Math.max(rawDt, 0.001)) * 0.1;
    this.pulse += rawDt;
    this.anim.update(rawDt);
    this.fx.update(dt);
    for (let r = 0; r < REELS; r++) this.landT[r] = (this.landT[r] ?? 9) + dt;
    this.updateActors();
    if (this.spinResolve) this.stepSpin(dt);
    this.drawAnticipation(rawDt);
    this.renderAll();
    // Transformación de cámara: zoom de impacto + temblor, centrados en la escena.
    const size = this.app.renderer.screen.width;
    const base = size / WORLD;
    let ox = 0;
    let oy = 0;
    if (this.shakeAmp > 0.05) {
      ox = (Math.random() - 0.5) * this.shakeAmp * base;
      oy = (Math.random() - 0.5) * this.shakeAmp * base;
      this.shakeAmp *= Math.pow(0.002, rawDt);
    } else this.shakeAmp = 0;
    if (this.zoom > 0.001) this.zoom *= Math.pow(0.0015, rawDt);
    else this.zoom = 0;
    this.world.pivot.set(WORLD / 2, WORLD / 2);
    this.world.scale.set(base * (1 + this.zoom));
    this.world.position.set(size / 2 + ox, size / 2 + oy);
    if (this.overlayDirty || this.winCells || this.highlight || this.stacks.length)
      this.drawOverlay();
    this.overlayDirty = false;
  }

  /** Modo captura/pruebas: detiene el reloj real; el tiempo avanza solo con `advance(dt)` (determinista). */
  freezeTime(): void {
    this.app.ticker.stop();
  }

  advance(dt: number): void {
    this.update(dt);
    this.app.render();
  }

  // ---------------------------------------------------------------- giro
  /**
   * Gira los 5 rodillos y aterriza en `plans`. Emite `spinStart`, `reelAccelerated`, `reelStop` (impacto),
   * `allReelsStopped`. Resuelve cuando todos terminaron (incluido el rebote).
   */
  spin(plans: readonly ReelPlan[], opts: SpinOptions = {}): Promise<void> {
    if (plans.length !== REELS) throw new RangeError('Se esperan 5 planes de rodillo');
    this.cancelSpin();
    this.clearDecorations();
    this.bus.emit({ type: 'spinStart', reels: REELS });
    if (opts.instant ?? this.reducedMotion()) {
      this.anticipating.clear();
      plans.forEach((p, r) => {
        this.grid[r] = [...p.final];
        this.bus.emit({ type: 'reelStop', reel: r, symbols: p.final });
      });
      this.renderAll();
      this.bus.emit({ type: 'allReelsStopped' });
      return Promise.resolve();
    }
    const c = this.cfg.reels;
    this.clock = 0;
    const ant = [...(opts.anticipate ?? [])].sort((a, b) => a - b);
    this.anticipating = new Set(ant);
    plans.forEach((plan, r) => {
      const k = ant.indexOf(r);
      const extra = k >= 0 ? ANTICIPATION_EXTRA * (k + 1) : 0;
      this.runtimes[r] = {
        motion: new ReelMotion(c, c.minCruise + r * c.stagger + extra),
        plan,
        old: [...(this.grid[r] ?? [])],
        start: r * c.startStagger,
        accelerated: false,
        stopped: false,
        done: false,
      };
    });
    return new Promise<void>((resolve) => {
      this.spinResolve = resolve;
    });
  }

  private stepSpin(dt: number): void {
    this.clock += dt;
    let allDone = true;
    for (let r = 0; r < REELS; r++) {
      const rt = this.runtimes[r];
      if (!rt || rt.done) continue;
      const local = this.clock - rt.start;
      const m = rt.motion;
      if (!rt.accelerated && local >= this.cfg.reels.accelTime) {
        rt.accelerated = true;
        this.bus.emit({ type: 'reelAccelerated', reel: r });
      }
      if (!rt.stopped && local >= m.impactTime) {
        rt.stopped = true;
        this.anticipating.delete(r);
        this.bus.emit({ type: 'reelStop', reel: r, symbols: rt.plan.final });
        // El siguiente rodillo en anticipación entra en tensión cuando para el anterior.
        const next = [...this.anticipating].sort((a, b) => a - b)[0];
        if (next !== undefined && next === r + 1)
          this.bus.emit({ type: 'anticipation', reel: next });
      }
      if (local >= m.totalTime) {
        rt.done = true;
        this.grid[r] = [...rt.plan.final];
        this.runtimes[r] = null;
      } else allDone = false;
    }
    if (allDone) {
      const resolve = this.spinResolve;
      this.spinResolve = null;
      this.bus.emit({ type: 'allReelsStopped' });
      resolve?.();
    }
  }

  /** Rodillos que siguen girando en anticipación (para el marco luminoso). */
  private anticipating = new Set<number>();
  private readonly anticipationFrame = new Graphics();
  private anticipationClock = 0;

  private drawAnticipation(dt: number): void {
    const g = this.anticipationFrame;
    g.clear();
    if (!this.spinResolve || this.anticipating.size === 0) return;
    this.anticipationClock += dt;
    const first = Math.min(...this.anticipating);
    // Solo el rodillo que está a punto de parar se ilumina (el resto espera).
    const prevStopped =
      first === 0 || !this.runtimes[first - 1] || this.runtimes[first - 1]?.stopped;
    if (!prevStopped) return;
    const pulse = 0.55 + 0.45 * Math.sin(this.anticipationClock * 14);
    const low = this.fx.flashScale < 1;
    g.roundRect(first * CELL + 4, 4, CELL - 8, WORLD - 8, 18).stroke({
      color: 0xffd32a,
      width: low ? 6 : 8 + 6 * pulse,
      alpha: low ? 0.7 : 0.5 + 0.5 * pulse,
    });
    if (!low)
      g.rect(first * CELL, 0, CELL, WORLD).fill({ color: 0xffd32a, alpha: 0.06 + 0.06 * pulse });
  }

  /**
   * «Reducir destellos»: baja flashes de pantalla, temblores y zoom de impacto, y cambia las ráfagas
   * de rayos por resplandores suaves. Independiente de `prefers-reduced-motion`.
   */
  setLowFlash(on: boolean): void {
    this.lowFlash = on;
    this.fx.flashScale = on ? 0.15 : 1;
  }
  private lowFlash = false;

  /** Detiene todo de inmediato en el resultado final (botón "parar"). Mantiene los eventos y el orden. */
  skipSpin(): void {
    if (!this.spinResolve) return;
    this.clock += 100;
    this.stepSpin(0);
  }

  private cancelSpin(): void {
    if (!this.spinResolve) return;
    this.skipSpin();
  }

  get spinning(): boolean {
    return this.spinResolve !== null;
  }

  // ---------------------------------------------------------------- render de rodillos
  private renderAll(): void {
    const cfg = this.cfg.reels;
    for (let r = 0; r < REELS; r++) {
      const col = this.cols[r];
      if (!col) continue;
      const rt = this.runtimes[r];
      let p = 0;
      let speedN = 0;
      if (rt) {
        const local = Math.max(0, this.clock - rt.start);
        p = rt.motion.position(local);
        speedN = Math.min(1.2, rt.motion.speed(local) / cfg.maxSpeed);
      }
      const stretch = 1 + cfg.stretchMax * speedN;
      const base = j0(p);
      for (let k = 0; k < POOL; k++) {
        const s = col.sprites[k];
        if (!s) continue;
        const j = base + k;
        let id: string | undefined;
        if (rt) id = symbolAt(j, rt.old, rt.plan.strip, rt.plan.stop, rt.motion.travel);
        else id = j >= 0 && j < ROWS ? this.grid[r]?.[j] : undefined;
        const y = (j - p + 0.5) * CELL;
        if (id === undefined || id === '' || y < -CELL || y > WORLD + CELL) {
          s.visible = false;
          continue;
        }
        s.visible = true;
        const t = this.tex(id);
        if (s.texture !== t) s.texture = t;
        s.label = id;
        s.y = y;
        const sc = CELL / TEX_PX;
        if (!rt && !this.reducedMotion()) {
          // Reposo: respiración propia de cada símbolo + squash al aterrizar.
          const ip = idlePose(id, this.pulse, (r * 5 + j) * 0.7);
          const ls = landScale(this.landT[r] ?? 9);
          s.y = y + ip.dy;
          s.rotation = ip.rot;
          s.scale.set(sc * ip.sx * ls.sx, sc * ip.sy * ls.sy);
        } else {
          s.rotation = 0;
          s.scale.set(sc, sc * stretch);
        }
        s.alpha = this.quality === 'low' ? 1 - 0.3 * Math.min(1, speedN) : 1;
      }
      // Desenfoque de movimiento ∝ velocidad (alta calidad) + estelas de velocidad.
      const q = this.cfg.quality[this.quality];
      if (q.blurFilter && speedN > 0.08) {
        col.blur.strengthY = cfg.blurMax * Math.min(1, speedN);
        col.holder.filters = [col.blur];
      } else col.holder.filters = null;
      col.streak.alpha = rt ? 0.28 * Math.min(1, speedN) : 0;
      col.streak.tilePosition.y = (p * CELL * 1.7) % 154;
    }
  }

  /** Símbolos que ve el jugador ahora mismo por rodillo/fila (para tests: reposo = rejilla). */
  visibleSymbols(): string[][] {
    return this.cols.map((col) => {
      const out: string[] = [];
      for (let f = 0; f < ROWS; f++) {
        const y = (f + 0.5) * CELL;
        const hit = col.sprites.find((s) => s.visible && Math.abs(s.y - y) < CELL * 0.1);
        out.push(hit?.label ?? '');
      }
      return out;
    });
  }

  // ---------------------------------------------------------------- decoraciones
  setGrid(grid: readonly (readonly string[])[]): void {
    this.grid = grid.map((c) => [...c]);
    this.renderAll();
  }

  setStacks(stacks: readonly MysteryStack[], symbol = 'nebula'): void {
    this.stacks = [...stacks];
    for (const t of this.stackTiles) {
      this.stackLayer.removeChild(t.sprite);
      t.sprite.destroy();
    }
    this.stackTiles = [];
    this.drawStackBack(stacks);
    for (const st of stacks) {
      for (let row = st.top; row <= st.bottom; row++) this.addStackTile(st.reel, row, symbol);
    }
    this.overlayDirty = true;
  }

  /**
   * Fondo opaco bajo las pilas: los símbolos que giran por debajo no se transparentan.
   * `skip` excluye celdas (p. ej. filas de extensión que aún no han aparecido).
   */
  drawStackBack(
    stacks: readonly MysteryStack[],
    skip: (reel: number, row: number) => boolean = () => false,
  ): void {
    this.stackBack.clear();
    for (const st of stacks) {
      for (let row = Math.max(0, st.top); row <= Math.min(ROWS - 1, st.bottom); row++) {
        if (skip(st.reel, row)) continue;
        this.stackBack
          .rect(st.reel * CELL, row * CELL, CELL, CELL)
          .fill(st.reel % 2 ? 0x121a3a : 0x0f1631);
      }
    }
  }

  /** Quita el fondo opaco de las pilas (durante la caída, mientras no hay giro). */
  clearStackBack(): void {
    this.stackBack.clear();
  }

  /** Crea una loseta de pila (también fuera de la rejilla; la máscara la recorta). */
  addStackTile(reel: number, row: number, symbol = 'nebula'): Sprite {
    const sprite = this.symbolSprite(symbol);
    sprite.position.set(reel * CELL + CELL / 2, (row + 0.5) * CELL);
    this.stackLayer.addChild(sprite);
    this.stackTiles.push({ sprite, reel, row });
    return sprite;
  }

  get tiles(): readonly { sprite: Sprite; reel: number; row: number }[] {
    return this.stackTiles;
  }

  symbolTexture(id: string): Texture {
    return this.tex(id);
  }

  /** Sprite centrado de un símbolo, del tamaño de una celda. */
  symbolSprite(id: string): Sprite {
    const s = new Sprite(this.tex(id));
    s.anchor.set(0.5);
    s.scale.set(CELL / TEX_PX);
    return s;
  }

  // ---------------------------------------------------------------- símbolos premiados
  /** Los símbolos premiados cobran vida (cada familia se mueve distinto) hasta el siguiente giro. */
  playWin(cells: readonly { reel: number; row: number; id: string }[]): void {
    this.clearWin();
    const reduced = this.reducedMotion();
    for (const c of cells) {
      const col = this.grid[c.reel];
      if (!col) continue;
      this.hiddenCells.push({ reel: c.reel, row: c.row, id: col[c.row] ?? c.id });
      col[c.row] = '';
      const glow = new Sprite(this.fxTex.dot);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = hex(symbolColor(c.id));
      glow.width = CELL * 1.7;
      glow.height = CELL * 1.7;
      glow.alpha = 0;
      const sprite = this.symbolSprite(c.id);
      const x = c.reel * CELL + CELL / 2;
      const y = c.row * CELL + CELL / 2;
      glow.position.set(x, y);
      sprite.position.set(x, y);
      this.actorLayer.addChild(glow, sprite);
      this.actors.push({
        sprite,
        glow,
        reel: c.reel,
        row: c.row,
        id: c.id,
        t0: this.pulse,
        phase: c.reel * 5 + c.row,
        sparkTick: 0,
      });
      if (!reduced) {
        this.fx.burst({
          x,
          y,
          count: 10,
          colors: [hex(symbolColor(c.id)), 0xffffff],
          kind: 'spark',
          speed: [100, 340],
          life: [0.3, 0.7],
          size: [0.12, 0.32],
        });
      }
    }
    this.renderAll();
  }

  private updateActors(): void {
    if (this.actors.length === 0) return;
    const reduced = this.reducedMotion();
    for (const a of this.actors) {
      const t = this.pulse - a.t0;
      const x = a.reel * CELL + CELL / 2;
      const y = a.row * CELL + CELL / 2;
      const base = CELL / TEX_PX;
      const p = reduced ? idlePose(a.id, 0) : winPose(a.id, t, a.phase);
      a.sprite.position.set(x, y + p.dy);
      a.sprite.rotation = p.rot;
      a.sprite.scale.set(base * p.sx, base * p.sy);
      a.glow.position.set(x, y + p.dy);
      a.glow.alpha = Math.min(1, 0.25 + 0.6 * p.glow) * Math.min(1, t * 4);
      // Destellos periódicos (más frecuentes en alta calidad).
      const tick = Math.floor(t * (this.quality === 'high' ? 3 : 1.5));
      if (!reduced && tick !== a.sparkTick) {
        a.sparkTick = tick;
        this.fx.burst({
          x,
          y: y + p.dy,
          count: 3,
          colors: [hex(symbolColor(a.id)), 0xffffff],
          kind: 'spark',
          speed: [60, 200],
          life: [0.3, 0.6],
          size: [0.1, 0.24],
        });
      }
    }
  }

  /** Quita los actores de premio y devuelve los símbolos a la rejilla. */
  clearWin(): void {
    for (const a of this.actors) {
      a.sprite.destroy();
      a.glow.destroy();
    }
    this.actors = [];
    for (const h of this.hiddenCells) {
      const col = this.grid[h.reel];
      if (col) col[h.row] = h.id;
    }
    this.hiddenCells = [];
  }

  get winActorCount(): number {
    return this.actors.length;
  }

  /**
   * Desaparición de los símbolos premiados: crecen un instante, giran y estallan en fragmentos.
   * Las celdas quedan vacías (listas para reponerse).
   */
  async exitWin(): Promise<void> {
    const actors = [...this.actors];
    this.actors = [];
    this.bus.emit({ type: 'symbolsExit', count: actors.length });
    await Promise.all(
      actors.map(async (a, i) => {
        const x = a.reel * CELL + CELL / 2;
        const y = a.row * CELL + CELL / 2;
        if (!(await this.anim.wait(i * 0.05).done)) return;
        const base = CELL / TEX_PX;
        const st = { k: 1, rot: a.sprite.rotation, alpha: 1 };
        await this.anim.tween({
          target: st,
          to: { k: 1.4 },
          duration: 0.16,
          ease: backOut,
          onUpdate: () => {
            a.sprite.scale.set(base * st.k);
          },
        }).done;
        this.fx.burst({
          x,
          y,
          count: 26,
          colors: [hex(symbolColor(a.id)), 0xffffff, 0xffd32a],
          kind: 'spark',
          speed: [180, 620],
          life: [0.4, 0.9],
          size: [0.15, 0.4],
          gravity: 400,
        });
        this.fx.shockwave(x, y, hex(symbolColor(a.id)), 300, 0.5);
        await this.anim.tween({
          target: st,
          to: { k: 0, rot: st.rot + 3, alpha: 0 },
          duration: 0.28,
          ease: quadIn,
          onUpdate: () => {
            a.sprite.scale.set(base * st.k);
            a.sprite.rotation = st.rot;
            a.glow.alpha *= 0.9;
          },
        }).done;
        a.sprite.destroy();
        a.glow.destroy();
      }),
    );
    this.shake(6);
    this.hiddenCells = [];
  }

  get fxTextures(): FxTextures {
    return this.fxTex;
  }

  /** Tinte de ambiente durante el bonus (`null` lo apaga con un fundido). */
  setBonusMode(color: number | null): void {
    if (color !== null) this.bonusTint.tint = color;
    void this.anim.tween({
      target: this.bonusTint,
      to: { alpha: color === null ? 0 : 0.16 },
      duration: 0.9,
      tag: 'bonusTint',
    });
  }

  /** Contador de tirada del bonus (esquina superior izquierda); `null` lo oculta. */
  setSpinBadge(text: string | null, punch = true): void {
    this.spinBadge.visible = text !== null;
    if (text === null) return;
    this.spinBadgeText.text = text;
    if (punch && !this.reducedMotion()) {
      this.spinBadge.scale.set(1.5);
      void this.anim.tween({
        target: this.spinBadge.scale,
        to: { x: 1, y: 1 },
        duration: 0.5,
        ease: backOut,
        tag: 'spinBadge',
      });
    }
  }

  /** Marca de multiplicador del bonus (círculo con "x4"). `null` lo oculta. */
  setMultiplierBadge(value: number | null): void {
    this.badge.visible = value !== null;
    if (value !== null) this.badgeText.text = `x${value}`;
  }

  get multiplierBadge(): { node: Container; text: Text } {
    return { node: this.badge, text: this.badgeText };
  }

  clearDecorations(): void {
    this.clearWin();
    this.highlight = null;
    this.labels = [];
    this.winCells = null;
    this.setBanner(null);
    this.syncLabels();
    this.overlayDirty = true;
  }

  setWinCells(cells: readonly (readonly [number, number])[]): void {
    this.winCells = new Set(cells.map(([r, f]) => `${r},${f}`));
    this.overlayDirty = true;
  }

  showLine(cells: readonly (readonly [number, number])[], symbol: string): void {
    this.highlight = { cells: cells.map(([r, f]) => [r, f]), color: hex(symbolColor(symbol)) };
    this.overlayDirty = true;
  }

  setLabels(labels: { reel: number; row: number; text: string }[]): void {
    this.labels = labels;
    this.syncLabels();
  }

  private syncLabels(): void {
    this.labels.forEach((l, i) => {
      let t = this.labelPool[i];
      if (!t) {
        t = new Text({
          text: '',
          style: {
            fontFamily: 'system-ui, sans-serif',
            fontWeight: '800',
            fontSize: 44,
            fill: 0xffd32a,
            stroke: { color: 0x000000, width: 7 },
          },
        });
        t.anchor.set(0.5);
        this.labelPool.push(t);
        this.hud.addChild(t);
      }
      t.text = l.text;
      t.position.set(l.reel * CELL + CELL / 2, l.row * CELL + CELL * 0.8);
      t.visible = true;
    });
    for (let i = this.labels.length; i < this.labelPool.length; i++) {
      const t = this.labelPool[i];
      if (t) t.visible = false;
    }
  }

  setWinMeter(text: string | null, tier = 'none'): void {
    this.meter = text ? { text, tier } : null;
    this.meterText.text = text ?? '';
    this.meterText.visible = !!text;
    this.meterBar.clear();
    if (text) this.meterBar.rect(0, 0, WORLD, 120).fill({ color: 0x050814, alpha: 0.8 });
  }

  setBanner(text: string | null, sub = ''): void {
    this.bannerBg.clear();
    this.bannerTitle.text = text ?? '';
    this.bannerSub.text = sub;
    this.bannerTitle.visible = !!text;
    this.bannerSub.visible = !!text;
    if (text) this.bannerBg.rect(0, 350, WORLD, 300).fill({ color: 0x050814, alpha: 0.72 });
  }

  shake(amplitude: number): void {
    if (this.reducedMotion()) return;
    const k = this.lowFlash ? 0.25 : 1;
    this.shakeAmp = Math.max(this.shakeAmp, amplitude * this.cfg.shakeScale * 2 * k);
  }

  /** Golpe de cámara: zoom breve que se relaja (impactos y premios grandes). */
  punch(amount: number): void {
    if (this.reducedMotion()) return;
    this.zoom = Math.max(this.zoom, amount * (this.lowFlash ? 0.3 : 1));
  }

  flash(): void {
    if (!this.reducedMotion()) this.fx.flash(0xffffff, 0.4, 0.45);
  }

  /** Estallido de monedas/confeti. `rain`: lluvia desde arriba (premios grandes). */
  celebrate(intensity: number, rain = false): void {
    if (this.reducedMotion()) return;
    const colors = [0xffd32a, 0xff9f43, 0x48dbfb, 0xe056fd, 0x2ed573];
    this.fx.burst({
      x: WORLD / 2,
      y: WORLD / 2,
      count: Math.round(50 * intensity),
      colors,
      kind: 'spark',
      speed: [250, 900],
      life: [0.6, 1.4],
      size: [0.25, 0.7],
      gravity: 500,
      drag: 0.8,
    });
    this.fx.burst({
      x: WORLD / 2,
      y: WORLD / 2,
      count: Math.round(20 * intensity),
      colors: [0xffd32a],
      kind: 'coin',
      speed: [250, 800],
      angle: -Math.PI / 2,
      spread: 2.2,
      life: [1.2, 2.2],
      size: [0.3, 0.5],
      gravity: 900,
    });
    if (intensity >= 2) {
      this.fx.shockwave(WORLD / 2, WORLD / 2, 0xffd32a, 1100, 0.9);
      this.fx.lightBurst(WORLD / 2, WORLD / 2, 0xfff3a0, 900, 1.1);
    }
    if (rain) this.fx.coinRain(Math.round(30 * intensity));
  }

  private drawOverlay(): void {
    const g = this.overlay;
    g.clear();
    for (const st of this.stacks) {
      const top = Math.max(0, st.top);
      const bottom = Math.min(ROWS - 1, st.bottom);
      if (bottom < top) continue;
      g.roundRect(
        st.reel * CELL + 4,
        top * CELL + 4,
        CELL - 8,
        (bottom - top + 1) * CELL - 8,
        10,
      ).stroke({ width: 6, color: 0xe056fd });
    }
    if (this.winCells) {
      for (let r = 0; r < REELS; r++) {
        for (let f = 0; f < ROWS; f++) {
          if (!this.winCells.has(`${r},${f}`))
            g.rect(r * CELL, f * CELL, CELL, CELL).fill({ color: 0x050814, alpha: 0.55 });
        }
      }
      const glow = 0.6 + 0.4 * Math.sin(this.pulse * 8);
      for (const key of this.winCells) {
        const [r, f] = key.split(',').map(Number) as [number, number];
        g.roundRect(r * CELL + 6, f * CELL + 6, CELL - 12, CELL - 12, 10).stroke({
          width: 6,
          color: 0xffd32a,
          alpha: glow,
        });
      }
    }
    if (this.highlight) {
      const { cells, color } = this.highlight;
      cells.forEach(([r, f], i) => {
        const x = r * CELL + CELL / 2;
        const y = f * CELL + CELL / 2;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke({ width: 8, color, alpha: 0.95 });
      for (const [r, f] of cells) {
        g.roundRect(r * CELL + 6, f * CELL + 6, CELL - 12, CELL - 12, 10).stroke({
          width: 6,
          color,
        });
      }
    }
    const bigTier = this.meter && ['big', 'mega', 'max'].includes(this.meter.tier);
    const k = bigTier && !this.reducedMotion() ? 1 + Math.sin(this.pulse * 12) * 0.04 : 1;
    this.meterText.scale.set(k);
  }

  destroy(): void {
    this.anim.clear();
    this.fx.clear();
    this.bus.clear();
    this.app.destroy(false, { children: true });
  }
}

function j0(p: number): number {
  return Math.floor(p) - 1;
}
