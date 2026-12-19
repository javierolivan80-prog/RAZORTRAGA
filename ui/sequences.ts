/**
 * Secuencias de presentación dramáticas (solo visuales; el motor ya decidió todo):
 *  - revealMystery : las nebulosas se voltean una a una y revelan el símbolo.
 *  - coinHops      : las monedas (cometas) saltan una tras otra, cada salto con su sonido creciente.
 *  - prizeWheel    : una ruleta por moneda; gira, tensión, y se detiene en el múltiplo de la apuesta que
 *                    ya fijó el motor (x1, x2, x3, x5, x10…).
 *  - descendStacks : las pilas de nebulosas de los Free Spins bajan con anticipación, caída, impacto y
 *                    asentamiento; sube el multiplicador con golpe de luz.
 * Todo corre en el Animator (delta time) y emite eventos para que el audio se sincronice.
 */
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { MysteryStack } from '../engine/types.ts';
import {
  backOut,
  bounceOutEase,
  cubicOut,
  cubicIn,
  elasticOut,
  quadIn,
  quadOut,
  quintOut,
} from './anim/easing.ts';
import { CELL, ROWS, WORLD } from './anim/layout.ts';
import type { ReelView } from './reels.ts';

const PALETTE = [
  0x2e86de, 0x1abc9c, 0x2ed573, 0xa3cb38, 0xffd32a, 0xff9f43, 0xff5e57, 0xe056fd, 0xfff3a0,
];
const TWO_PI = Math.PI * 2;
const mod = (a: number, n: number): number => ((a % n) + n) % n;

const center = (reel: number, row: number): { x: number; y: number } => ({
  x: reel * CELL + CELL / 2,
  y: row * CELL + CELL / 2,
});

export interface WheelOptions {
  reel: number;
  row: number;
  /** Premio en cx (sin multiplicador) que fijó el motor. */
  prizeCx: number;
  /** Valores posibles de la ruleta (cx), de menor a mayor. */
  values: readonly number[];
  /** Multiplicador del bonus aplicado a este premio (1 en la base). */
  multiplier: number;
  /** Versión corta (monedas siguientes de la misma tirada). */
  quick?: boolean;
}

export interface DescendOptions {
  /** Símbolo que muestran las pilas tras el revelado. */
  symbol: string;
  /** Símbolo real de una celda que queda al descubierto al bajar la pila. */
  uncover: (reel: number, row: number) => string | undefined;
}

export class Sequences {
  constructor(private readonly v: ReelView) {}

  // ------------------------------------------------------------------ revelado
  async revealMystery(
    cells: readonly (readonly [number, number])[],
    newId: string,
    finalGrid: readonly (readonly string[])[],
  ): Promise<void> {
    const ordered = [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const total = ordered.length;
    const stagger = Math.min(0.2, 1.4 / Math.max(1, total));
    await Promise.all(
      ordered.map(([r, f], i) => this.flipCell(r, f, newId, i, total, i * stagger)),
    );
    this.v.setGrid(finalGrid);
    for (const t of this.v.tiles) {
      t.sprite.texture = this.v.symbolTexture(newId);
      t.sprite.visible = true;
    }
  }

  private flipCell(
    r: number,
    f: number,
    newId: string,
    index: number,
    total: number,
    delay: number,
  ): Promise<boolean> {
    const v = this.v;
    const { x, y } = center(r, f);
    const tile = v.tiles.find((t) => t.reel === r && t.row === f);
    const spr = v.symbolSprite('nebula');
    spr.position.set(x, y);
    v.effectLayer.addChild(spr);
    const base = spr.scale.x;
    // Ocultamos lo que hay debajo mientras el volteo deja ver el fondo.
    const hold = v.grid[r]?.[f];
    const finish = (): void => {
      spr.destroy();
      if (v.grid[r]) v.grid[r][f] = newId;
      if (tile) tile.sprite.visible = true;
    };
    const run = async (): Promise<boolean> => {
      if (delay > 0 && !(await v.anim.wait(delay).done)) return false;
      if (v.grid[r]) v.grid[r][f] = '';
      if (tile) tile.sprite.visible = false;
      v.fx.glow(x, y, CELL * 1.5, 0xe056fd, 0.5);
      // Vibración de carga + giro hacia el canto.
      await v.anim.tween({
        target: spr.scale,
        to: { x: 0, y: base * 1.18 },
        duration: 0.2,
        ease: cubicIn,
        onUpdate: (p) => {
          spr.rotation = Math.sin(p * 18) * 0.12 * p;
        },
      }).done;
      spr.texture = v.symbolTexture(newId);
      spr.rotation = 0;
      v.bus.emit({ type: 'revealCell', index, total });
      v.fx.burst({
        x,
        y,
        count: 16,
        colors: [0xffffff, 0xe056fd, 0xffd32a],
        kind: 'spark',
        speed: [120, 420],
        life: [0.3, 0.7],
        size: [0.15, 0.4],
      });
      await v.anim.parallel([
        v.anim.tween({
          target: spr.scale,
          to: { x: base, y: base },
          duration: 0.38,
          ease: backOut,
        }),
      ]);
      return true;
    };
    return run().then((ok) => {
      if (hold !== undefined && !ok && v.grid[r]) v.grid[r][f] = hold;
      finish();
      return ok;
    });
  }

  // ------------------------------------------------------------------ monedas que saltan
  async coinHops(cells: readonly (readonly [number, number])[], gap = 0.26): Promise<void> {
    const v = this.v;
    const total = cells.length;
    await Promise.all(
      cells.map(async ([r, f], i) => {
        const { x, y } = center(r, f);
        const spr = v.symbolSprite('comet');
        spr.position.set(x, y);
        const hold = v.grid[r]?.[f];
        const base = spr.scale.x;
        if (!(await v.anim.wait(i * gap).done)) return;
        v.effectLayer.addChild(spr);
        if (v.grid[r]) v.grid[r][f] = '';
        v.bus.emit({ type: 'coinHop', index: i, total });
        v.fx.glow(x, y, CELL * 1.4, 0xffd32a, 0.6);
        const up = { dy: 0, k: base };
        await v.anim.tween({
          target: up,
          to: { dy: -150, k: base * 1.45 },
          duration: 0.2,
          ease: quadOut,
          onUpdate: () => {
            spr.y = y + up.dy;
            spr.scale.set(up.k);
          },
        }).done;
        await v.anim.tween({
          target: up,
          to: { dy: 0, k: base },
          duration: 0.55,
          ease: bounceOutEase,
          onUpdate: () => {
            spr.y = y + up.dy;
            spr.scale.set(up.k);
          },
        }).done;
        v.fx.burst({
          x,
          y: y + CELL * 0.3,
          count: 14,
          colors: [0xffd32a, 0xfff3a0],
          kind: 'spark',
          speed: [100, 360],
          angle: -Math.PI / 2,
          spread: 2.6,
          life: [0.3, 0.7],
          size: [0.15, 0.35],
          gravity: 500,
        });
        v.shake(7);
        v.punch(0.02);
        spr.destroy();
        if (v.grid[r] && hold !== undefined) v.grid[r][f] = hold;
      }),
    );
    // Pausa breve tras el último salto antes de las ruletas.
    await v.anim.wait(0.3).done;
  }

  // ------------------------------------------------------------------ ruleta de premio
  async prizeWheel(o: WheelOptions): Promise<void> {
    const v = this.v;
    const n = o.values.length;
    const idx = o.values.indexOf(o.prizeCx);
    if (n < 2 || idx < 0) return;
    const R = 235;
    const seg = TWO_PI / n;
    const c = center(o.reel, o.row);
    const cx = Math.min(WORLD - R - 24, Math.max(R + 24, c.x));
    const cy = Math.min(WORLD - R - 24, Math.max(R + 24, c.y));
    const big = o.prizeCx >= 5000;

    const dim = new Graphics().rect(0, 0, WORLD, WORLD).fill({ color: 0x02030c, alpha: 0.66 });
    dim.alpha = 0;
    const wheel = new Container();
    wheel.position.set(cx, cy);
    wheel.scale.set(0);
    const body = new Container();
    const hit = new Graphics();
    const style = {
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '800' as const,
      fill: 0xffffff,
      stroke: { color: 0x10122e, width: 6 },
    };
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + i * seg;
      const a1 = a0 + seg;
      const g = new Graphics();
      g.moveTo(0, 0)
        .arc(0, 0, R, a0, a1)
        .closePath()
        .fill(PALETTE[i % PALETTE.length] ?? 0xffffff);
      g.moveTo(0, 0)
        .arc(0, 0, R, a0, a1)
        .closePath()
        .stroke({ width: 3, color: 0x10122e, alpha: 0.8 });
      body.addChild(g);
      const mid = a0 + seg / 2;
      const t = new Text({
        text: `x${(o.values[i] ?? 0) / 100}`,
        style: { ...style, fontSize: 40 },
      });
      t.anchor.set(0.5);
      t.position.set(Math.cos(mid) * R * 0.7, Math.sin(mid) * R * 0.7);
      t.rotation = mid + Math.PI / 2;
      body.addChild(t);
    }
    const winA0 = -Math.PI / 2 + idx * seg;
    hit
      .moveTo(0, 0)
      .arc(0, 0, R, winA0, winA0 + seg)
      .closePath()
      .fill(0xffffff);
    hit.alpha = 0;
    body.addChild(hit);
    const rim = new Graphics();
    rim.circle(0, 0, R + 8).stroke({ width: 16, color: 0xffd32a });
    rim.circle(0, 0, R + 18).stroke({ width: 4, color: 0x8a6a00 });
    for (let i = 0; i < 24; i++) {
      const a = (TWO_PI * i) / 24;
      rim.circle(Math.cos(a) * (R + 8), Math.sin(a) * (R + 8), 4.5).fill(0xfff7c2);
    }
    const hub = new Graphics()
      .circle(0, 0, 46)
      .fill(0x151a40)
      .circle(0, 0, 46)
      .stroke({ width: 6, color: 0xffd32a });
    const coin = v.symbolSprite('comet');
    coin.scale.set(coin.scale.x * 0.5);
    const pointer = new Container();
    pointer.position.set(0, -R - 14);
    pointer.addChild(
      new Graphics()
        .poly([-24, -30, 24, -30, 0, 34])
        .fill(0xffffff)
        .poly([-24, -30, 24, -30, 0, 34])
        .stroke({ width: 5, color: 0xc0392b }),
    );
    wheel.addChild(body, rim, hub, coin, pointer);
    v.effectLayer.addChild(dim, wheel);

    const value = (o.values[idx] ?? 0) / 100;
    const total = value * o.multiplier;
    const cleanup = (): void => {
      dim.destroy();
      wheel.destroy({ children: true });
    };

    v.bus.emit({ type: 'wheelStart', values: n });
    v.shake(5);
    v.punch(0.05);
    v.fx.lightBurst(cx, cy, 0xffd32a, 900, 0.8);
    await Promise.all([
      v.anim.tween({ target: dim, to: { alpha: 1 }, duration: 0.22 }).done,
      v.anim.tween({ target: wheel.scale, to: { x: 1, y: 1 }, duration: 0.4, ease: backOut }).done,
    ]);

    // Giro con frenada larga (tensión) y "tic" por cada sector que pasa bajo el puntero.
    const turns = o.quick ? 2 : 4;
    const off = (Math.random() - 0.5) * 0.6; // posición visual dentro del sector (no cambia el premio)
    const target = TWO_PI * turns - (idx + 0.5 + off) * seg;
    let last = 0;
    let kick = 0;
    await v.anim.tween({
      target: body,
      to: { rotation: target },
      duration: o.quick ? 1.7 : 3.2,
      ease: quintOut,
      onUpdate: () => {
        const cur = Math.floor(mod(-body.rotation, TWO_PI) / seg);
        if (cur !== last) {
          last = cur;
          kick = 0.45;
          v.bus.emit({ type: 'wheelTick' });
          if (o.quick || Math.random() < 0.6) {
            v.fx.burst({
              x: cx,
              y: cy - R - 10,
              count: 3,
              colors: [0xfff3a0, 0xffffff],
              kind: 'spark',
              speed: [120, 320],
              angle: -Math.PI / 2,
              spread: 1.6,
              life: [0.2, 0.45],
              size: [0.1, 0.22],
              gravity: 500,
            });
          }
        }
        kick *= 0.86;
        pointer.rotation = kick;
      },
    }).done;
    pointer.rotation = 0;

    // Parada: el sector ganador parpadea.
    await v.anim.wait(0.25).done;
    v.bus.emit({ type: 'wheelStop', prizeCx: o.prizeCx, big });
    const tier = big ? 0xff5e57 : value >= 10 ? 0xffd32a : 0x48dbfb;
    v.anim.value({
      from: 0,
      to: 1,
      duration: 0.8,
      onValue: (k) => {
        hit.alpha = 0.55 * Math.abs(Math.sin(k * Math.PI * 4)) * (1 - k * 0.5);
      },
    });
    v.fx.shockwave(cx, cy, tier, 900, 0.8);
    v.fx.burst({
      x: cx,
      y: cy,
      count: 40 + (big ? 50 : 0),
      colors: [0xffd32a, 0xfff3a0, tier],
      kind: 'coin',
      speed: [250, 700],
      angle: -Math.PI / 2,
      spread: 2.8,
      life: [0.9, 1.6],
      size: [0.25, 0.45],
      gravity: 900,
    });
    if (big) {
      v.fx.lightBurst(cx, cy, 0xfff3a0, 1000, 1.1);
      v.flash();
    }
    v.shake(big ? 26 : 12);
    v.punch(big ? 0.12 : 0.07);
    v.fx.flash(tier, big ? 0.55 : 0.3, 0.5);
    v.fx.shockwave(cx, cy, 0xffffff, 1300, 1.0);
    if (value >= 10) v.fx.coinRain(big ? 60 : 30);

    const pop = new Text({
      text: `x${value}`,
      style: {
        ...style,
        fontSize: 210,
        fill: 0xffd32a,
        stroke: { color: 0x2a1500, width: 14 },
      },
    });
    pop.anchor.set(0.5);
    pop.position.set(cx, cy);
    pop.scale.set(0);
    v.effectLayer.addChild(pop);
    await v.anim.tween({ target: pop.scale, to: { x: 1, y: 1 }, duration: 0.55, ease: elasticOut })
      .done;
    await v.anim.wait(big ? 0.9 : 0.5).done;

    if (o.multiplier > 1) {
      const mult = new Text({
        text: `×${o.multiplier}`,
        style: { ...style, fontSize: 110, fill: 0xe056fd, stroke: { color: 0x1a0030, width: 12 } },
      });
      mult.anchor.set(0.5);
      mult.position.set(cx, cy + 150);
      mult.scale.set(0);
      v.effectLayer.addChild(mult);
      await v.anim.tween({ target: mult.scale, to: { x: 1, y: 1 }, duration: 0.4, ease: backOut })
        .done;
      v.fx.shockwave(cx, cy + 150, 0xe056fd, 600, 0.6);
      await v.anim.wait(0.3).done;
      pop.text = `x${total}`;
      pop.scale.set(1.5);
      v.fx.lightBurst(cx, cy, 0xfff3a0, 800, 0.9);
      v.shake(8);
      await v.anim.tween({
        target: pop.scale,
        to: { x: 1, y: 1 },
        duration: 0.45,
        ease: elasticOut,
      }).done;
      await v.anim.wait(0.5).done;
      mult.destroy();
    }

    // Salida.
    await Promise.all([
      v.anim.tween({ target: wheel.scale, to: { x: 0.2, y: 0.2 }, duration: 0.3, ease: quadIn })
        .done,
      v.anim.tween({ target: wheel, to: { alpha: 0 }, duration: 0.3 }).done,
      v.anim.tween({ target: pop, to: { alpha: 0 }, duration: 0.3 }).done,
      v.anim.tween({ target: dim, to: { alpha: 0 }, duration: 0.3 }).done,
    ]);
    pop.destroy();
    cleanup();
  }

  // ------------------------------------------------------------------ caída de pilas (Free Spins)
  async descendStacks(
    before: readonly MysteryStack[],
    after: readonly MysteryStack[],
    o: DescendOptions,
  ): Promise<void> {
    const v = this.v;
    const a = v.anim;
    const stackReels = [...new Set(before.map((s) => s.reel))];
    for (const t of v.tiles) {
      t.sprite.visible = true;
      t.sprite.texture = v.symbolTexture(o.symbol);
    }
    const base = CELL / 256;
    v.clearStackBack();
    for (const s of before) {
      const col = v.grid[s.reel];
      if (!col) continue;
      for (let r = Math.max(0, s.top); r <= Math.min(ROWS - 1, s.bottom); r++) col[r] = '';
    }

    // 1) Anticipación: las pilas vibran y brillan.
    v.bus.emit({ type: 'stackAnticipate' });
    for (const s of before) {
      const top = Math.max(0, s.top);
      const bottom = Math.min(ROWS - 1, s.bottom);
      v.fx.glow(
        s.reel * CELL + CELL / 2,
        ((top + bottom + 1) / 2) * CELL,
        CELL * 2.4,
        0xe056fd,
        0.9,
      );
    }
    await a.value({
      from: 0,
      to: 1,
      duration: 0.8,
      onValue: (k) => {
        const amp = k * k;
        for (const t of v.tiles) {
          t.sprite.x = t.reel * CELL + CELL / 2 + Math.sin(k * 90 + t.row) * 4 * amp;
          t.sprite.scale.set(base * (1 + 0.06 * amp * Math.abs(Math.sin(k * 20))));
        }
        if (k > 0.1) v.shake(1.2 * amp);
      },
    }).done;
    for (const t of v.tiles) t.sprite.x = t.reel * CELL + CELL / 2;

    // 2) Caída: aceleran hacia abajo una fila por pila.
    const shiftOf = (reel: number): number => {
      const b = before.find((s) => s.reel === reel);
      const af = after.find((s) => s.reel === reel);
      return b && af ? af.top - b.top : 1;
    };
    for (const s of before) {
      const keep = new Set<number>();
      const af = after.find((x) => x.reel === s.reel);
      if (af) for (let r = af.top; r <= af.bottom; r++) keep.add(r);
      for (let r = Math.max(0, s.top); r <= Math.min(ROWS - 1, s.bottom); r++) {
        if (keep.has(r)) continue;
        const real = o.uncover(s.reel, r);
        const col = v.grid[s.reel];
        if (real && col) col[r] = real;
      }
    }
    const startY = new Map(v.tiles.map((t) => [t, t.sprite.y]));
    await a.value({
      from: 0,
      to: 1,
      duration: 0.42,
      ease: quadIn,
      onValue: (k) => {
        for (const t of v.tiles) t.sprite.y = (startY.get(t) ?? 0) + k * shiftOf(t.reel) * CELL;
        for (const t of v.tiles) t.sprite.scale.set(base, base * (1 + 0.12 * k));
      },
    }).done;

    // 3) Impacto + asentamiento elástico.
    v.bus.emit({ type: 'stackLand', reels: stackReels.length });
    for (const s of after) {
      const bottom = Math.min(ROWS - 1, s.bottom);
      const x = s.reel * CELL + CELL / 2;
      const y = (bottom + 1) * CELL;
      v.fx.shockwave(x, Math.min(WORLD - 20, y - 20), 0xe056fd, 520, 0.6);
      v.fx.burst({
        x,
        y: Math.min(WORLD - 12, y - 10),
        count: 70,
        colors: [0xe056fd, 0xffffff, 0x9b59b6, 0xffd32a],
        speed: [150, 520],
        angle: -Math.PI / 2,
        spread: 2.9,
        life: [0.35, 0.9],
        size: [0.15, 0.4],
        gravity: 600,
      });
    }
    v.shake(30);
    v.punch(0.09);
    v.fx.flash(0xe056fd, 0.5, 0.6);
    for (const s of after) {
      const x = s.reel * CELL + CELL / 2;
      v.fx.lightBurst(x, WORLD - 60, 0xe056fd, 520, 0.8);
    }
    await a.value({
      from: 0,
      to: 1,
      duration: 0.6,
      onValue: (k) => {
        const s = Math.exp(-5 * k) * Math.cos(k * 20);
        for (const t of v.tiles) t.sprite.scale.set(base * (1 + 0.06 * s), base * (1 - 0.14 * s));
      },
    }).done;

    // 4) Recarga: vuelven a ser nebulosas (misterio) con pulso de luz.
    for (const t of v.tiles) t.sprite.texture = v.symbolTexture('nebula');
    v.setStacks(after);

    // 5) Extensión (baliza): filas nuevas surgen una a una.
    const known = new Set<string>();
    for (const s of before) {
      for (let r = s.top; r <= s.bottom; r++) known.add(`${s.reel},${r + shiftOf(s.reel)}`);
    }
    const fresh = v.tiles.filter((t) => !known.has(`${t.reel},${t.row}`));
    if (fresh.length > 0) {
      v.bus.emit({ type: 'stackExtend', rows: fresh.length });
      for (const t of fresh) t.sprite.scale.set(0);
      await Promise.all(
        fresh.map(async (t, i) => {
          if (!(await a.wait(i * 0.14).done)) return;
          const x = t.reel * CELL + CELL / 2;
          const y = (t.row + 0.5) * CELL;
          v.fx.lightBurst(x, Math.max(30, y), 0xe056fd, 380, 0.6);
          await a.tween({
            target: t.sprite.scale,
            to: { x: base, y: base },
            duration: 0.45,
            ease: backOut,
          }).done;
        }),
      );
    }
    await a.wait(0.25).done;
  }

  // ------------------------------------------------------------------ multiplicador
  async punchMultiplier(value: number): Promise<void> {
    const v = this.v;
    const { node, text } = v.multiplierBadge;
    node.visible = true;
    const pos = { x: node.x, y: node.y };
    let swapped = false;
    v.bus.emit({ type: 'multiplierUp', value });
    v.shake(14);
    v.punch(0.08);
    v.fx.flash(0xffd32a, 0.35, 0.5);
    v.fx.coinRain(24);
    v.fx.shockwave(pos.x, pos.y, 0xe056fd, 420, 0.6);
    v.fx.lightBurst(pos.x, pos.y, 0xfff3a0, 420, 0.7);
    v.fx.burst({
      x: pos.x,
      y: pos.y,
      count: 24,
      colors: [0xffd32a, 0xe056fd, 0xffffff],
      kind: 'spark',
      speed: [150, 480],
      life: [0.4, 0.9],
      size: [0.2, 0.5],
    });
    await v.anim.value({
      from: 0,
      to: 1,
      duration: 0.8,
      ease: (t) => t,
      onValue: (k) => {
        if (k > 0.3 && !swapped) {
          swapped = true;
          text.text = `x${value}`;
        }
        node.scale.set(1 + 1.5 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - 0.4 * k));
      },
    }).done;
    node.scale.set(1);
    text.text = `x${value}`;
  }

  // ------------------------------------------------------------------ presentación del bonus
  /**
   * Tarjeta de activación del bonus: se oscurece la escena, giran rayos de luz, el título cae letra a letra
   * con impacto, aparecen las reglas una a una y estalla un golpe final.
   */
  async bonusIntro(o: {
    kicker: string;
    title: string;
    lines: readonly string[];
    accent: number;
  }): Promise<void> {
    const v = this.v;
    const a = v.anim;
    const textStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '900' as const,
      fill: 0xffd32a,
      stroke: { color: 0x2a0a55, width: 16 },
    };
    const dim = new Graphics().rect(0, 0, WORLD, WORLD).fill({ color: 0x05020f, alpha: 0.88 });
    dim.alpha = 0;
    const rays = new Sprite(v.fxTextures.rays);
    rays.anchor.set(0.5);
    rays.position.set(WORLD / 2, 470);
    rays.width = 1700;
    rays.height = 1700;
    rays.tint = o.accent;
    rays.alpha = 0;
    rays.blendMode = 'add';
    const card = new Container();
    v.effectLayer.addChild(dim, rays, card);

    const kicker = new Text({
      text: o.kicker,
      style: { ...textStyle, fontSize: 50, fill: 0xffffff, stroke: { color: 0x2a0a55, width: 9 } },
    });
    kicker.anchor.set(0.5);
    kicker.position.set(WORLD / 2, 290);
    kicker.alpha = 0;
    card.addChild(kicker);

    // Título letra a letra.
    const titleBox = new Container();
    titleBox.position.set(WORLD / 2, 470);
    const letters: Text[] = [];
    let width = 0;
    for (const ch of o.title) {
      const t = new Text({
        text: ch === ' ' ? '\u00a0' : ch,
        style: { ...textStyle, fontSize: 150 },
      });
      t.anchor.set(0.5);
      letters.push(t);
      width += t.width + 6;
    }
    let cursor = -width / 2;
    for (const t of letters) {
      t.x = cursor + t.width / 2;
      cursor += t.width + 6;
      t.alpha = 0;
      t.y = -520;
      titleBox.addChild(t);
    }
    titleBox.scale.set(Math.min(1, 900 / width));
    card.addChild(titleBox);

    const lineTexts = o.lines.map((text, i) => {
      const t = new Text({
        text,
        style: {
          ...textStyle,
          fontSize: 44,
          fill: 0xffffff,
          stroke: { color: 0x2a0a55, width: 8 },
        },
      });
      t.anchor.set(0.5);
      t.position.set(WORLD / 2, 640 + i * 68);
      t.scale.set(0);
      card.addChild(t);
      return t;
    });

    v.bus.emit({ type: 'bonusBoom' });
    v.shake(10);
    await Promise.all([
      a.tween({ target: dim, to: { alpha: 1 }, duration: 0.35 }).done,
      a.tween({ target: rays, to: { alpha: 0.5 }, duration: 0.6 }).done,
      a.tween({ target: kicker, to: { alpha: 1 }, duration: 0.4, delay: 0.15 }).done,
    ]);
    a.value({
      from: 0,
      to: 1,
      duration: 9,
      tag: 'rays',
      onValue: (k) => {
        rays.rotation = k * 4;
      },
    });

    for (const [i, t] of letters.entries()) {
      if (t.text.trim() === '') continue;
      a.cue(i * 0.075, () => {
        v.bus.emit({ type: 'bonusTitleLand', index: i, total: letters.length });
        t.alpha = 1;
        void a.tween({ target: t, to: { y: 0 }, duration: 0.42, ease: bounceOutEase });
        a.cue(0.2, () => {
          const wx = titleBox.x + t.x * titleBox.scale.x;
          v.fx.burst({
            x: wx,
            y: 520,
            count: 8,
            colors: [0xffd32a, 0xffffff, o.accent],
            kind: 'spark',
            speed: [80, 300],
            angle: -Math.PI / 2,
            spread: 2.6,
            life: [0.25, 0.6],
            size: [0.12, 0.3],
            gravity: 500,
          });
          v.shake(4);
        });
      });
    }
    await a.wait(letters.length * 0.075 + 0.65).done;

    v.fx.shockwave(WORLD / 2, 470, o.accent, 1300, 0.9);
    v.fx.lightBurst(WORLD / 2, 470, 0xfff3a0, 1100, 1.0);
    v.fx.flash(0xffffff, 0.45, 0.5);
    v.shake(26);
    v.punch(0.1);
    v.bus.emit({ type: 'bonusBoom' });

    for (const [i, t] of lineTexts.entries()) {
      v.bus.emit({ type: 'bonusLine', index: i });
      v.fx.shockwave(WORLD / 2, t.y, o.accent, 500, 0.5);
      await a.tween({ target: t.scale, to: { x: 1, y: 1 }, duration: 0.4, ease: backOut }).done;
      await a.wait(0.35).done;
    }
    await a.wait(1.1).done;

    await Promise.all([
      a.tween({ target: card, to: { alpha: 0 }, duration: 0.4 }).done,
      a.tween({ target: card.scale, to: { x: 1.12, y: 1.12 }, duration: 0.4, ease: quadIn }).done,
      a.tween({ target: rays, to: { alpha: 0 }, duration: 0.4 }).done,
      a.tween({ target: dim, to: { alpha: 0 }, duration: 0.5 }).done,
    ]);
    a.cancelTag('rays');
    dim.destroy();
    rays.destroy();
    card.destroy({ children: true });
  }

  /** Cierre del bonus: contador del premio total que sube con tics, monedas y golpe final. */
  async bonusOutro(o: {
    title: string;
    total: number;
    format: (v: number) => string;
    detail: string;
    accent: number;
    celebrate: boolean;
  }): Promise<void> {
    const v = this.v;
    const a = v.anim;
    const style = {
      fontFamily: 'system-ui, sans-serif',
      fontWeight: '900' as const,
      fill: 0xffd32a,
      stroke: { color: 0x2a0a55, width: 14 },
    };
    const dim = new Graphics().rect(0, 0, WORLD, WORLD).fill({ color: 0x05020f, alpha: 0.88 });
    dim.alpha = 0;
    const rays = new Sprite(v.fxTextures.rays);
    rays.anchor.set(0.5);
    rays.position.set(WORLD / 2, 500);
    rays.width = 1700;
    rays.height = 1700;
    rays.tint = o.accent;
    rays.alpha = 0;
    rays.blendMode = 'add';
    const card = new Container();
    v.effectLayer.addChild(dim, rays, card);
    const title = new Text({ text: o.title, style: { ...style, fontSize: 84, fill: 0xffffff } });
    title.anchor.set(0.5);
    title.position.set(WORLD / 2, 300);
    title.scale.set(Math.min(1, 900 / title.width));
    const counter = new Text({ text: o.format(0), style: { ...style, fontSize: 200 } });
    counter.anchor.set(0.5);
    counter.position.set(WORLD / 2, 500);
    const detail = new Text({
      text: o.detail,
      style: { ...style, fontSize: 40, fill: 0xffffff, stroke: { color: 0x2a0a55, width: 7 } },
    });
    detail.anchor.set(0.5);
    detail.position.set(WORLD / 2, 690);
    card.addChild(title, counter, detail);
    card.alpha = 0;

    await Promise.all([
      a.tween({ target: dim, to: { alpha: 1 }, duration: 0.35 }).done,
      a.tween({ target: card, to: { alpha: 1 }, duration: 0.35 }).done,
      a.tween({ target: rays, to: { alpha: o.celebrate ? 0.45 : 0.15 }, duration: 0.6 }).done,
    ]);
    a.value({
      from: 0,
      to: 1,
      duration: 12,
      tag: 'rays',
      onValue: (k) => {
        rays.rotation = k * 5;
      },
    });
    v.bus.emit({ type: 'bonusBoom' });

    if (o.total > 0) {
      const dur = o.celebrate ? Math.min(4.2, 2 + Math.log10(1 + o.total) * 0.6) : 1.4;
      let lastTick = 0;
      let lastBurst = 0;
      await a.value({
        from: 0,
        to: o.total,
        duration: dur,
        ease: cubicOut,
        onValue: (x) => {
          counter.text = o.format(x);
          const frac = x / o.total;
          counter.scale.set(1 + 0.08 * Math.sin(frac * 40) * (1 - frac));
          const step = Math.floor(frac * 60);
          if (step !== lastTick) {
            lastTick = step;
            v.bus.emit({ type: 'countTick' });
          }
          if (o.celebrate && frac - lastBurst > 0.05) {
            lastBurst = frac;
            v.fx.burst({
              x: WORLD / 2,
              y: 520,
              count: 10,
              colors: [0xffd32a, 0xfff3a0, o.accent],
              kind: 'coin',
              speed: [250, 650],
              angle: -Math.PI / 2,
              spread: 2.6,
              life: [0.8, 1.4],
              size: [0.25, 0.42],
              gravity: 900,
            });
            v.shake(3);
          }
        },
      }).done;
      counter.text = o.format(o.total);
      counter.scale.set(1);
    }
    v.bus.emit({ type: 'countDone', celebrate: o.celebrate && o.total > 0 });
    if (o.celebrate && o.total > 0) {
      v.fx.shockwave(WORLD / 2, 500, 0xffd32a, 1400, 1.0);
      v.fx.lightBurst(WORLD / 2, 500, 0xfff3a0, 1200, 1.2);
      v.fx.flash(0xffffff, 0.5, 0.6);
      v.fx.coinRain(80);
      v.shake(28);
      v.punch(0.12);
      counter.scale.set(1.4);
      await a.tween({ target: counter.scale, to: { x: 1, y: 1 }, duration: 0.6, ease: elasticOut })
        .done;
      await a.wait(1.8).done;
    } else {
      await a.wait(1.2).done;
    }
    await Promise.all([
      a.tween({ target: card, to: { alpha: 0 }, duration: 0.45 }).done,
      a.tween({ target: rays, to: { alpha: 0 }, duration: 0.45 }).done,
      a.tween({ target: dim, to: { alpha: 0 }, duration: 0.55 }).done,
    ]);
    a.cancelTag('rays');
    dim.destroy();
    rays.destroy();
    card.destroy({ children: true });
  }
}
