/**
 * Sistema de efectos reutilizable (partículas, destellos, ondas, ráfagas de luz, brillos).
 * Solo presentación: se alimenta de eventos y nunca conoce premios ni decide nada.
 * Partículas con pool de sprites y tope configurable por calidad (sin fugas ni picos de GC).
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Animator } from '../anim/animator.ts';
import { cubicOut, quadOut, sineInOut } from '../anim/easing.ts';
import type { FxQualityConfig } from '../anim/config.ts';
import type { FxTextures } from './textures.ts';

export type ParticleKind = 'dot' | 'spark' | 'coin';

export interface BurstOptions {
  x: number;
  y: number;
  count: number;
  colors: readonly number[];
  kind?: ParticleKind;
  /** px/s */
  speed?: [number, number];
  /** Ángulo central en rad (0 = derecha, −π/2 = arriba) y apertura total. */
  angle?: number;
  spread?: number;
  life?: [number, number];
  gravity?: number;
  size?: [number, number];
  additive?: boolean;
  /** Rotación aleatoria máxima en rad/s. */
  spin?: number;
  drag?: number;
}

interface Particle {
  sprite: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  s0: number;
  s1: number;
  spin: number;
  /** Las monedas giran sobre sí mismas (efecto de volteo en eje X). */
  flip: boolean;
}

function rand(a: number, b: number): number {
  // Aleatoriedad solo visual; nunca influye en el resultado del juego.
  return a + Math.random() * (b - a);
}

export class FxSystem {
  readonly layer = new Container();
  /**
   * Factor de intensidad de destellos (1 = normal). Con «Reducir destellos» baja a 0,15: los flashes de
   * pantalla completa casi desaparecen y las ráfagas de rayos pasan a resplandor suave.
   */
  flashScale = 1;
  private readonly particles: Particle[] = [];
  private readonly free: Sprite[] = [];
  private readonly temp = new Set<Sprite>();

  constructor(
    private readonly tex: FxTextures,
    private readonly anim: Animator,
    private readonly quality: () => FxQualityConfig,
    private readonly world: { w: number; h: number },
  ) {
    this.layer.label = 'fx';
  }

  /** Objetos de efecto vivos (para tests de limpieza). */
  get activeCount(): number {
    return this.particles.length + this.temp.size;
  }

  private textureOf(kind: ParticleKind): Texture {
    return kind === 'coin' ? this.tex.coin : kind === 'spark' ? this.tex.spark : this.tex.dot;
  }

  private acquire(texture: Texture): Sprite {
    const s = this.free.pop() ?? new Sprite(texture);
    s.texture = texture;
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 1;
    s.rotation = 0;
    s.scale.set(1);
    s.tint = 0xffffff;
    s.blendMode = 'normal';
    this.layer.addChild(s);
    return s;
  }

  private release(s: Sprite): void {
    this.layer.removeChild(s);
    s.visible = false;
    this.free.push(s);
  }

  burst(o: BurstOptions): void {
    const q = this.quality();
    const n = Math.max(0, Math.round(o.count * q.particleScale));
    const kind = o.kind ?? 'dot';
    const texture = this.textureOf(kind);
    const [smin, smax] = o.speed ?? [150, 450];
    const [lmin, lmax] = o.life ?? [0.5, 1.1];
    const [zmin, zmax] = o.size ?? [0.2, 0.5];
    const angle = o.angle ?? 0;
    const spread = o.spread ?? Math.PI * 2;
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= q.maxParticles) return;
      const s = this.acquire(texture);
      const a = angle + (Math.random() - 0.5) * spread;
      const sp = rand(smin, smax);
      const color = o.colors[Math.floor(Math.random() * o.colors.length)] ?? 0xffffff;
      s.tint = color;
      s.x = o.x;
      s.y = o.y;
      if (o.additive ?? kind !== 'coin') s.blendMode = 'add';
      const life = rand(lmin, lmax);
      const sz = rand(zmin, zmax);
      s.scale.set(sz);
      s.rotation = Math.random() * Math.PI * 2;
      this.particles.push({
        sprite: s,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: o.gravity ?? 0,
        drag: o.drag ?? 0,
        life,
        maxLife: life,
        s0: sz,
        s1: kind === 'coin' ? sz : sz * 0.2,
        spin: (Math.random() - 0.5) * (o.spin ?? 6),
        flip: kind === 'coin',
      });
    }
  }

  /** Lluvia de monedas desde arriba. */
  coinRain(count: number): void {
    const q = this.quality();
    const n = Math.round(count * q.particleScale);
    for (let i = 0; i < n; i++) {
      this.burst({
        x: rand(0, this.world.w),
        y: rand(-this.world.h * 0.5, -20),
        count: 1 / q.particleScale,
        colors: [0xffd32a],
        kind: 'coin',
        speed: [120, 300],
        angle: Math.PI / 2,
        spread: 0.5,
        life: [2.2, 3.4],
        gravity: 500,
        size: [0.28, 0.5],
        spin: 8,
      });
    }
  }

  private addTemp(texture: Texture, x: number, y: number, color: number, additive = true): Sprite {
    const s = this.acquire(texture);
    s.x = x;
    s.y = y;
    s.tint = color;
    if (additive) s.blendMode = 'add';
    this.temp.add(s);
    return s;
  }

  private endTemp(s: Sprite): void {
    this.temp.delete(s);
    this.release(s);
  }

  /** Destello a pantalla completa (se desvanece). */
  flash(color = 0xffffff, alpha = 0.5, duration = 0.35): void {
    alpha *= this.flashScale;
    if (alpha < 0.02) return;
    const s = this.addTemp(this.tex.square, this.world.w / 2, this.world.h / 2, color);
    s.width = this.world.w;
    s.height = this.world.h;
    s.alpha = alpha;
    void this.anim.tween({
      target: s,
      to: { alpha: 0 },
      duration,
      ease: quadOut,
      tag: 'fx',
      onComplete: () => {
        this.endTemp(s);
      },
    });
    // Tween cancelado (cancelTag) → limpieza en clear().
  }

  /** Anillo de onda expansiva. */
  shockwave(x: number, y: number, color = 0xffd32a, maxSize = 700, duration = 0.7): void {
    const s = this.addTemp(this.tex.ring, x, y, color);
    s.width = 40;
    s.height = 40;
    s.alpha = 0.95;
    const target = { size: 40, alpha: 0.95 };
    void this.anim.tween({
      target,
      to: { size: maxSize, alpha: 0 },
      duration,
      ease: cubicOut,
      tag: 'fx',
      onUpdate: () => {
        s.width = target.size;
        s.height = target.size;
        s.alpha = target.alpha;
      },
      onComplete: () => {
        this.endTemp(s);
      },
    });
  }

  /** Ráfaga de rayos de luz giratoria. */
  lightBurst(x: number, y: number, color = 0xfff3a0, size = 520, duration = 0.9): void {
    if (!this.quality().heavyLight || this.flashScale < 1) {
      this.glow(x, y, size * 0.7, color, duration);
      return;
    }
    const s = this.addTemp(this.tex.rays, x, y, color);
    s.width = size * 0.3;
    s.height = size * 0.3;
    const st = { size: size * 0.3, alpha: 0.9, rot: 0 };
    void this.anim.tween({
      target: st,
      to: { size, alpha: 0, rot: 1.1 },
      duration,
      ease: quadOut,
      tag: 'fx',
      onUpdate: () => {
        s.width = st.size;
        s.height = st.size;
        s.alpha = st.alpha;
        s.rotation = st.rot;
      },
      onComplete: () => {
        this.endTemp(s);
      },
    });
  }

  /** Resplandor suave que respira y se apaga. */
  glow(x: number, y: number, size: number, color: number, duration = 0.8): void {
    const s = this.addTemp(this.tex.dot, x, y, color);
    const st = { k: 0 };
    void this.anim.tween({
      target: st,
      to: { k: 1 },
      duration,
      ease: sineInOut,
      tag: 'fx',
      onUpdate: () => {
        const pulse = Math.sin(st.k * Math.PI);
        s.width = size * (0.7 + 0.5 * pulse);
        s.height = size * (0.7 + 0.5 * pulse);
        s.alpha = 0.85 * pulse;
      },
      onComplete: () => {
        this.endTemp(s);
      },
    });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.release(p.sprite);
        this.particles.splice(i, 1);
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      const s = p.sprite;
      s.x += p.vx * dt;
      s.y += p.vy * dt;
      s.rotation += p.spin * dt;
      const sc = p.s0 + (p.s1 - p.s0) * k;
      if (p.flip) {
        s.scale.set(sc * Math.abs(Math.cos(k * 14 + p.spin)), sc);
        s.rotation = 0;
      } else s.scale.set(sc);
      s.alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    }
  }

  /** Elimina todos los efectos activos de inmediato (cambio de escena/cancelación). */
  clear(): void {
    this.anim.cancelTag('fx');
    for (const p of this.particles) this.release(p.sprite);
    this.particles.length = 0;
    for (const s of [...this.temp]) this.endTemp(s);
  }
}
