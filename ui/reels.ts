/**
 * Renderizador Canvas 2D de la rejilla 5×5 y presentador de resultados.
 * Solo dibuja y secuencia el `RoundResult` ya calculado por el motor.
 */
import type { MysteryStack, StageResult } from '../engine/types.ts';
import { SYMBOL_COLORS, drawSymbol } from './symbols.ts';

const REELS = 5;
const ROWS = 5;

interface Highlight {
  cells: [number, number][];
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export class ReelView {
  private readonly ctx: CanvasRenderingContext2D;
  private size = 500;
  grid: string[][] = Array.from({ length: REELS }, () =>
    Array.from({ length: ROWS }, () => 'dust'),
  );
  /** Desplazamiento vertical (en celdas) por rodillo durante el giro. */
  private offsets = new Array<number>(REELS).fill(0);
  private spinning = new Array<boolean>(REELS).fill(false);
  private blurSymbols: string[] = [
    'planet',
    'moon',
    'rocket',
    'star',
    'shard',
    'gear',
    'antenna',
    'capsule',
  ];
  private stacks: MysteryStack[] = [];
  private highlight: Highlight | null = null;
  private labels: { reel: number; row: number; text: string }[] = [];
  private banner: { text: string; sub: string } | null = null;
  private particles: Particle[] = [];
  private revealFlash = 0;
  private frameReq = 0;
  private lastFrame = 0;
  /** Medición de fps durante el giro (para la depuración). */
  fps = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly reducedMotion: () => boolean,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible');
    this.ctx = ctx;
    this.resize();
    new ResizeObserver(() => {
      this.resize();
    }).observe(canvas);
    this.loop(performance.now());
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.size = Math.max(200, Math.floor(rect.width));
    this.canvas.width = Math.floor(this.size * dpr);
    this.canvas.height = Math.floor(this.size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private loop = (t: number): void => {
    const dt = Math.min(0.05, (t - this.lastFrame) / 1000 || 0.016);
    if (this.spinning.some(Boolean)) this.fps = this.fps * 0.9 + (1 / Math.max(dt, 0.001)) * 0.1;
    this.lastFrame = t;
    for (let r = 0; r < REELS; r++)
      if (this.spinning[r]) this.offsets[r] = ((this.offsets[r] ?? 0) + dt * 18) % 1000;
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.revealFlash = Math.max(0, this.revealFlash - dt * 2);
    this.draw();
    this.frameReq = requestAnimationFrame(this.loop);
  };

  destroy(): void {
    cancelAnimationFrame(this.frameReq);
  }

  private draw(): void {
    const { ctx, size } = this;
    const cell = size / REELS;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0b0f24';
    ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < REELS; r++) {
      ctx.fillStyle = r % 2 ? '#121a3a' : '#0f1631';
      ctx.fillRect(r * cell, 0, cell, size);
      for (let f = 0; f < ROWS; f++) {
        const x = r * cell;
        const y = f * cell;
        const covered = this.stacks.some((st) => st.reel === r && f >= st.top && f <= st.bottom);
        if (this.spinning[r] && covered) {
          drawSymbol(ctx, 'nebula', x, y, cell);
        } else if (this.spinning[r]) {
          const off = this.offsets[r] ?? 0;
          const idx = Math.floor(off + f) % this.blurSymbols.length;
          const frac = off % 1;
          ctx.save();
          ctx.globalAlpha = 0.55;
          drawSymbol(ctx, this.blurSymbols[idx] ?? 'dust', x, y + frac * cell - cell / 2, cell);
          ctx.restore();
        } else {
          drawSymbol(ctx, this.grid[r]?.[f] ?? 'dust', x, y, cell);
        }
      }
    }
    // Pilas de misterio (contorno)
    for (const st of this.stacks) {
      const top = Math.max(0, st.top);
      const bottom = Math.min(ROWS - 1, st.bottom);
      if (bottom < top) continue;
      ctx.strokeStyle = '#e056fd';
      ctx.lineWidth = 3;
      ctx.strokeRect(st.reel * cell + 2, top * cell + 2, cell - 4, (bottom - top + 1) * cell - 4);
    }
    if (this.revealFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${this.revealFlash * 0.4})`;
      ctx.fillRect(0, 0, size, size);
    }
    if (this.highlight) {
      const { cells, color } = this.highlight;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      cells.forEach(([r, f], i) => {
        const px = r * cell + cell / 2;
        const py = f * cell + cell / 2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      for (const [r, f] of cells) {
        ctx.strokeRect(r * cell + 3, f * cell + 3, cell - 6, cell - 6);
      }
    }
    for (const l of this.labels) {
      ctx.font = `bold ${Math.round(cell * 0.22)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#000';
      const cx = l.reel * cell + cell / 2;
      const cy = l.row * cell + cell * 0.78;
      ctx.strokeText(l.text, cx, cy);
      ctx.fillStyle = '#ffd32a';
      ctx.fillText(l.text, cx, cy);
    }
    for (const p of this.particles) {
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    }
    ctx.globalAlpha = 1;
    if (this.banner) {
      ctx.fillStyle = 'rgba(5,8,20,0.72)';
      ctx.fillRect(0, size * 0.35, size, size * 0.3);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd32a';
      ctx.font = `bold ${Math.round(size * 0.075)}px system-ui, sans-serif`;
      ctx.fillText(this.banner.text, size / 2, size * 0.46);
      ctx.fillStyle = '#fff';
      ctx.font = `${Math.round(size * 0.045)}px system-ui, sans-serif`;
      ctx.fillText(this.banner.sub, size / 2, size * 0.56);
    }
  }

  // ------------------------------------------------------------ primitivas de animación

  setGrid(grid: readonly (readonly string[])[]): void {
    this.grid = grid.map((c) => [...c]);
  }

  setStacks(stacks: readonly MysteryStack[]): void {
    this.stacks = [...stacks];
  }

  clearDecorations(): void {
    this.highlight = null;
    this.labels = [];
    this.banner = null;
  }

  setBanner(text: string | null, sub = ''): void {
    this.banner = text ? { text, sub } : null;
  }

  startSpin(): void {
    this.clearDecorations();
    if (this.reducedMotion()) return;
    this.spinning.fill(true);
  }

  stopReel(r: number): void {
    this.spinning[r] = false;
  }

  stopAll(): void {
    this.spinning.fill(false);
  }

  flash(): void {
    if (!this.reducedMotion()) this.revealFlash = 1;
  }

  showLine(cells: readonly (readonly [number, number])[], symbol: string): void {
    this.highlight = {
      cells: cells.map(([r, f]) => [r, f]),
      color: SYMBOL_COLORS[symbol] ?? '#fff',
    };
  }

  setLabels(labels: { reel: number; row: number; text: string }[]): void {
    this.labels = labels;
  }

  celebrate(intensity: number): void {
    if (this.reducedMotion()) return;
    const colors = ['#ffd32a', '#ff9f43', '#48dbfb', '#e056fd', '#2ed573'];
    for (let i = 0; i < 40 * intensity; i++) {
      this.particles.push({
        x: this.size / 2,
        y: this.size / 2,
        vx: (Math.random() - 0.5) * 600, // efecto visual, no afecta al juego
        vy: -Math.random() * 500,
        life: 1 + Math.random(),
        color: colors[i % colors.length] ?? '#fff',
      });
    }
  }

  /** Estado actual para mostrar el resultado sin animación. */
  showStage(stage: StageResult): void {
    this.stopAll();
    this.setGrid(stage.grid);
  }
}
