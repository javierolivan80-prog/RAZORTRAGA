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
  coin?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  coin?: boolean;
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
  private winCells: Set<string> | null = null;
  private meter: { text: string; tier: string } | null = null;
  private shakeAmp = 0;
  private pulse = 0;
  private rings: { r: number; life: number }[] = [];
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
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 30);
    this.pulse += dt;
    for (const ring of this.rings) {
      ring.r += dt * this.size * 0.9;
      ring.life -= dt * 1.2;
    }
    this.rings = this.rings.filter((ring) => ring.life > 0);
    this.draw();
    this.frameReq = requestAnimationFrame(this.loop);
  };

  destroy(): void {
    cancelAnimationFrame(this.frameReq);
  }

  private draw(): void {
    const { ctx } = this;
    ctx.save();
    if (this.shakeAmp > 0.2) {
      // efecto visual: no afecta al juego
      ctx.translate((Math.random() - 0.5) * this.shakeAmp, (Math.random() - 0.5) * this.shakeAmp);
    }
    this.drawScene();
    ctx.restore();
  }

  private drawScene(): void {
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
    if (this.winCells) {
      for (let r = 0; r < REELS; r++) {
        for (let f = 0; f < ROWS; f++) {
          if (this.winCells.has(`${r},${f}`)) continue;
          ctx.fillStyle = 'rgba(5,8,20,0.55)';
          ctx.fillRect(r * cell, f * cell, cell, cell);
        }
      }
      const glow = 0.6 + 0.4 * Math.sin(this.pulse * 8);
      ctx.save();
      ctx.shadowColor = '#ffd32a';
      ctx.shadowBlur = 14 * glow;
      ctx.strokeStyle = '#ffd32a';
      ctx.lineWidth = 3;
      for (const key of this.winCells) {
        const [r, f] = key.split(',').map(Number) as [number, number];
        ctx.strokeRect(r * cell + 3, f * cell + 3, cell - 6, cell - 6);
      }
      ctx.restore();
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
      if (p.coin) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a67c00';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillRect(p.x, p.y, 4, 4);
      }
    }
    ctx.globalAlpha = 1;
    for (const ring of this.rings) {
      ctx.globalAlpha = Math.max(0, ring.life);
      ctx.strokeStyle = '#ffd32a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (this.meter) {
      const bigTier = ['big', 'mega', 'max'].includes(this.meter.tier);
      const scale = bigTier && !this.reducedMotion() ? 1 + Math.sin(this.pulse * 12) * 0.04 : 1;
      const fontPx = Math.round(size * (bigTier ? 0.075 : 0.055));
      ctx.fillStyle = 'rgba(5,8,20,0.8)';
      ctx.fillRect(0, 0, size, size * 0.12);
      ctx.save();
      ctx.translate(size / 2, size * 0.06);
      ctx.scale(scale, scale);
      ctx.font = `bold ${fontPx}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#000';
      ctx.strokeText(this.meter.text, 0, 0);
      const g = ctx.createLinearGradient(0, -fontPx / 2, 0, fontPx / 2);
      g.addColorStop(0, '#fff3a0');
      g.addColorStop(1, bigTier ? '#ff7a00' : '#ffd32a');
      ctx.fillStyle = g;
      if (bigTier) {
        ctx.shadowColor = '#ffb300';
        ctx.shadowBlur = 18;
      }
      ctx.fillText(this.meter.text, 0, 0);
      ctx.restore();
    }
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
    this.winCells = null;
  }

  setWinCells(cells: readonly (readonly [number, number])[]): void {
    this.winCells = new Set(cells.map(([r, f]) => `${r},${f}`));
  }

  setWinMeter(text: string | null, tier = 'none'): void {
    this.meter = text ? { text, tier } : null;
  }

  shake(amplitude: number): void {
    if (!this.reducedMotion()) this.shakeAmp = amplitude;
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

  /** Estallido de monedas/confeti. `rain`: lluvia desde arriba (premios grandes). */
  celebrate(intensity: number, rain = false): void {
    if (this.reducedMotion()) return;
    const colors = ['#ffd32a', '#ff9f43', '#48dbfb', '#e056fd', '#2ed573'];
    const n = Math.round(40 * intensity);
    for (let i = 0; i < n; i++) {
      // aleatoriedad solo visual, no afecta al juego
      const coin = i % 3 === 0;
      this.particles.push(
        rain
          ? {
              x: Math.random() * this.size,
              y: -10 - Math.random() * this.size * 0.4,
              vx: (Math.random() - 0.5) * 120,
              vy: 120 + Math.random() * 260,
              life: 2 + Math.random() * 1.5,
              color: coin ? '#ffd32a' : (colors[i % colors.length] ?? '#fff'),
              coin,
            }
          : {
              x: this.size / 2,
              y: this.size / 2,
              vx: (Math.random() - 0.5) * 700,
              vy: -Math.random() * 520,
              life: 1 + Math.random(),
              color: coin ? '#ffd32a' : (colors[i % colors.length] ?? '#fff'),
              coin,
            },
      );
    }
    if (intensity >= 2) this.rings.push({ r: 0, life: 1 });
  }

  /** Estado actual para mostrar el resultado sin animación. */
  showStage(stage: StageResult): void {
    this.stopAll();
    this.setGrid(stage.grid);
  }
}
