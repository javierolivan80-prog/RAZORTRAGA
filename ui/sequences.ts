/**
 * Secuencias de presentación dramáticas (solo visuales; el motor ya decidió todo):
 *  - rechargeStacks: tras los premios, las pilas vuelven a ser "?" antes de la siguiente tirada.
 *  - mysterySuspense: latido creciente, carga de luz y zoom antes del revelado (intriga).
 *  - revealMystery : la primera "?" se voltea despacio y el resto en cascada; golpe extra si es premium.
 *  - coinHops      : las monedas (cometas) saltan una tras otra, cada salto con su sonido creciente.
 *  - coinValues    : las monedas saltan, se voltean y muestran su valor (x1, x2… × apuesta) en su celda.
 *  - multiplyCoins : los Multi lanzan rayos y multiplican el valor de todas las monedas.
 *  - collectCoins  : las monedas vuelan al Colector; su contador sube moneda a moneda.
 *  - respinCard    : cartel de respin concedido por el Colector.
 *  - descendStacks : tras parar los rodillos, las pilas de "?" bajan con anticipación, caída, impacto y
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
} from './anim/easing.ts';
import { CELL, ROWS, WORLD } from './anim/layout.ts';
import type { ReelView } from './reels.ts';

const center = (reel: number, row: number): { x: number; y: number } => ({
  x: reel * CELL + CELL / 2,
  y: row * CELL + CELL / 2,
});

/** Moneda en la rejilla con su valor (cx) ya decidido por el motor. */
export interface CoinCell {
  reel: number;
  row: number;
  cx: number;
}

export interface DescendOptions {
  /** Símbolo que muestran las pilas tras el revelado. */
  symbol: string;
  /** Símbolo real de una celda que queda al descubierto al bajar la pila. */
  uncover: (reel: number, row: number) => string | undefined;
}

export class Sequences {
  constructor(private readonly v: ReelView) {}

  private setCell(reel: number, row: number, id: string): void {
    const col = this.v.grid[reel];
    if (col) col[row] = id;
  }

  // ------------------------------------------------------------------ suspense previo al revelado
  /**
   * Intriga antes del revelado: las "?" laten como un corazón cada vez más rápido, se cargan de luz,
   * vibran y la cámara se acerca poco a poco. Termina con un instante de silencio (inhalación).
   * `intense` (Free Spins) alarga y endurece la carga.
   */
  async mysterySuspense(
    cells: readonly (readonly [number, number])[],
    intense: boolean,
  ): Promise<void> {
    if (cells.length === 0) return;
    const v = this.v;
    const a = v.anim;
    const base = CELL / 256;
    const inStack = (r: number, f: number): boolean =>
      v.tiles.some((t) => t.reel === r && t.row === f);
    // Las "?" sueltas (no de pila) reciben una loseta temporal para poder animarlas igual.
    const loose = cells
      .filter(([r, f]) => !inStack(r, f))
      .map(([r, f]) => {
        const spr = v.symbolSprite('nebula');
        const { x, y } = center(r, f);
        spr.position.set(x, y);
        v.effectLayer.addChild(spr);
        return { sprite: spr, reel: r, row: f };
      });
    const targets = [...v.tiles.filter((t) => t.row >= 0 && t.row < ROWS), ...loose];
    const duration = intense ? 1.35 : 0.7;
    const beats = intense ? [0, 0.3, 0.52, 0.68, 0.8, 0.89] : [0, 0.45, 0.75];
    let nextBeat = 0;
    const halo = new Graphics();
    v.effectLayer.addChild(halo);
    v.bus.emit({ type: 'suspenseStart', cells: cells.length });
    await a.value({
      from: 0,
      to: 1,
      duration,
      onValue: (k) => {
        while (nextBeat < beats.length && k >= (beats[nextBeat] ?? 2)) {
          v.bus.emit({ type: 'suspenseBeat', index: nextBeat, total: beats.length });
          // Accesibilidad (WCAG 2.3.1): el sonido late cada vez más rápido, pero la luz solo destella
          // en golpes separados ≥ 0,4 s (≤ 3 destellos/s) y nunca con «Reducir destellos».
          const lit = intense ? [0, 1, 3] : [0, 1, 2];
          if (v.fx.flashScale >= 1 && lit.includes(nextBeat))
            for (const t of targets)
              v.fx.glow(
                t.sprite.x,
                t.sprite.y,
                CELL * (1.2 + 0.35 * nextBeat),
                0xe056fd,
                0.35 + 0.1 * nextBeat,
              );
          nextBeat++;
        }
        // Latido: pico justo tras cada golpe, más fuerte según avanza.
        const last = beats[Math.max(0, nextBeat - 1)] ?? 0;
        const since = Math.max(0, k - last) * duration;
        const thump = Math.exp(-since * 9) * (0.06 + 0.1 * k);
        const amp = k * k;
        halo.clear();
        for (const t of targets) {
          const jx = Math.sin(k * 140 + t.row * 2.1 + t.reel) * 5 * amp;
          const jy = Math.cos(k * 120 + t.reel * 1.3) * 3 * amp;
          t.sprite.x = t.reel * CELL + CELL / 2 + jx;
          t.sprite.y = (t.row + 0.5) * CELL + jy;
          t.sprite.scale.set(base * (1 + thump));
          t.sprite.rotation = Math.sin(k * 90 + t.reel) * 0.05 * amp;
          halo.roundRect(t.reel * CELL + 6, t.row * CELL + 6, CELL - 12, CELL - 12, 26).stroke({
            color: k > 0.75 ? 0xfff3a0 : 0xe056fd,
            width: 4 + 8 * amp,
            alpha: 0.25 + 0.6 * amp,
          });
        }
        if (intense) v.punch(0.05 * amp);
        if (k > 0.4) v.shake(3 * amp);
        if (Math.random() < 0.5 * k) {
          const t = targets[Math.floor(Math.random() * targets.length)];
          if (t)
            v.fx.burst({
              x: t.sprite.x,
              y: t.sprite.y,
              count: 2,
              colors: [0xe056fd, 0xffffff, 0xffd32a],
              kind: 'spark',
              speed: [60, 220],
              life: [0.2, 0.5],
              size: [0.1, 0.3],
            });
        }
      },
    }).done;
    // Inhalación: todo se congela un instante antes del primer volteo.
    halo.clear();
    for (const t of targets) {
      t.sprite.x = t.reel * CELL + CELL / 2;
      t.sprite.y = (t.row + 0.5) * CELL;
      t.sprite.rotation = 0;
      t.sprite.scale.set(base * 1.04);
    }
    await a.wait(intense ? 0.18 : 0.08).done;
    halo.destroy();
    for (const t of targets) t.sprite.scale.set(base);
    for (const l of loose) l.sprite.destroy();
  }

  // ------------------------------------------------------------------ revelado
  /**
   * Revela las "?": la primera se voltea despacio (máxima intriga), el resto cae en cascada rápida.
   * Con `premium` (comodín, monedas, símbolos altos) remata con un golpe de luz y onda expansiva.
   */
  async revealMystery(
    cells: readonly (readonly [number, number])[],
    newId: string,
    finalGrid: readonly (readonly string[])[],
    premium = false,
  ): Promise<void> {
    const v = this.v;
    const ordered = [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const total = ordered.length;
    // Las losetas de pila se ocultan ya: el volteo lo hace una copia exacta (sin dobles imágenes).
    const overlays = ordered.map(([r, f]) => {
      const spr = v.symbolSprite('nebula');
      const { x, y } = center(r, f);
      spr.position.set(x, y);
      v.effectLayer.addChild(spr);
      const tile = v.tiles.find((t) => t.reel === r && t.row === f);
      if (tile) tile.sprite.visible = false;
      this.setCell(r, f, '');
      return spr;
    });
    if (total > 0) {
      const first = ordered[0];
      const firstSpr = overlays[0];
      if (first && firstSpr)
        await this.flipCell(first[0], first[1], firstSpr, newId, 0, total, true);
      const stagger = Math.min(0.11, 0.9 / Math.max(1, total));
      await Promise.all(
        ordered.slice(1).map(([r, f], i) => {
          const spr = overlays[i + 1];
          if (!spr) return Promise.resolve(true);
          return v.anim
            .wait(i * stagger)
            .done.then((ok) => (ok ? this.flipCell(r, f, spr, newId, i + 1, total, false) : false));
        }),
      );
    }
    for (const t of v.tiles) {
      t.sprite.texture = v.symbolTexture(newId);
      t.sprite.visible = true;
      t.sprite.scale.set(CELL / 256);
    }
    v.setGrid(finalGrid);
    for (const spr of overlays) spr.destroy();
    if (premium && total > 0) {
      v.bus.emit({ type: 'revealSlam', symbol: newId });
      v.fx.flash(0xfff3a0, 0.5, 0.45);
      v.shake(26);
      v.punch(0.09);
      for (const [r, f] of ordered) {
        const { x, y } = center(r, f);
        v.fx.lightBurst(x, y, 0xffd32a, 420, 0.7);
      }
      const [r0, f0] = ordered[Math.floor(total / 2)] ?? [2, 2];
      const c = center(r0, f0);
      v.fx.shockwave(c.x, c.y, 0xffd32a, 900, 0.8);
      v.fx.coinRain(20);
    }
  }

  private async flipCell(
    r: number,
    f: number,
    spr: Sprite,
    newId: string,
    index: number,
    total: number,
    slow: boolean,
  ): Promise<boolean> {
    const v = this.v;
    const { x, y } = center(r, f);
    const base = CELL / 256;
    v.fx.glow(x, y, CELL * (slow ? 2 : 1.5), 0xe056fd, slow ? 0.9 : 0.5);
    // Giro hacia el canto: el primero se resiste (vibra y se estira) antes de ceder.
    const ok = await v.anim.tween({
      target: spr.scale,
      to: { x: 0, y: base * (slow ? 1.26 : 1.14) },
      duration: slow ? 0.42 : 0.16,
      ease: cubicIn,
      onUpdate: (p) => {
        spr.rotation = Math.sin(p * (slow ? 30 : 18)) * (slow ? 0.16 : 0.1) * p;
      },
    }).done;
    spr.texture = v.symbolTexture(newId);
    spr.rotation = 0;
    v.bus.emit({ type: 'revealCell', index, total });
    if (!ok) {
      spr.scale.set(base);
      return false;
    }
    v.fx.burst({
      x,
      y,
      count: slow ? 36 : 16,
      colors: [0xffffff, 0xe056fd, 0xffd32a],
      kind: 'spark',
      speed: [120, slow ? 560 : 420],
      life: [0.3, 0.8],
      size: [0.15, 0.45],
    });
    if (slow) {
      v.fx.shockwave(x, y, 0xe056fd, 360, 0.5);
      v.shake(10);
    }
    await v.anim.tween({
      target: spr.scale,
      to: { x: base, y: base },
      duration: slow ? 0.5 : 0.32,
      ease: backOut,
    }).done;
    spr.scale.set(base);
    return true;
  }

  /** Las pilas vuelven a ser "?" (volteo rápido) antes de la siguiente tirada. */
  async rechargeStacks(): Promise<void> {
    const v = this.v;
    const a = v.anim;
    const base = CELL / 256;
    const nebula = v.symbolTexture('nebula');
    const tiles = v.tiles.filter((t) => t.sprite.texture !== nebula);
    if (tiles.length === 0) return;
    v.bus.emit({ type: 'stackRecharge' });
    // Aplastamiento + destello (la loseta nunca desaparece: no se ve el fondo vacío).
    await a.parallel(
      tiles.map((t) =>
        a.tween({
          target: t.sprite.scale,
          to: { x: base * 1.12, y: base * 0.72 },
          duration: 0.1,
          ease: quadIn,
        }),
      ),
    );
    for (const t of tiles) {
      t.sprite.texture = nebula;
      if (t.row >= 0 && t.row < ROWS) {
        v.fx.glow(t.sprite.x, t.sprite.y, CELL * 1.3, 0xb06cff, 0.55);
        v.fx.burst({
          x: t.sprite.x,
          y: t.sprite.y,
          count: 5,
          colors: [0xe056fd, 0xffffff],
          kind: 'spark',
          speed: [60, 200],
          life: [0.2, 0.45],
          size: [0.1, 0.25],
        });
      }
    }
    await a.parallel(
      tiles.map((t) =>
        a.tween({
          target: t.sprite.scale,
          to: { x: base, y: base },
          duration: 0.22,
          ease: backOut,
        }),
      ),
    );
    for (const t of tiles) t.sprite.scale.set(base);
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

  // ------------------------------------------------------------------ valores de moneda
  /**
   * Las monedas saltan una tras otra; en el punto más alto se voltean y enseñan su valor (x1, x2… × apuesta)
   * dentro de la misma celda. Valores grandes (≥ x10) caen con más golpe.
   */
  async coinValues(coins: readonly CoinCell[], gap = 0.16): Promise<void> {
    const v = this.v;
    const total = coins.length;
    const ordered = [...coins].sort((a, b) => a.reel - b.reel || a.row - b.row);
    await Promise.all(
      ordered.map(async (c, i) => {
        const { x, y } = center(c.reel, c.row);
        const spr = v.symbolSprite('comet');
        spr.position.set(x, y);
        const base = spr.scale.x;
        if (!(await v.anim.wait(i * gap).done)) {
          spr.destroy();
          this.setCell(c.reel, c.row, `comet:${c.cx}`);
          return;
        }
        v.effectLayer.addChild(spr);
        this.setCell(c.reel, c.row, '');
        v.bus.emit({ type: 'coinHop', index: i, total });
        v.fx.glow(x, y, CELL * 1.5, 0xffd32a, 0.7);
        const big = c.cx >= 1000;
        const st = { dy: 0, sx: base, sy: base };
        const apply = (): void => {
          spr.y = y + st.dy;
          spr.scale.set(st.sx, st.sy);
        };
        // Salto + volteo hacia el canto.
        await v.anim.tween({
          target: st,
          to: { dy: big ? -190 : -130, sx: 0, sy: base * 1.35 },
          duration: 0.22,
          ease: quadOut,
          onUpdate: apply,
        }).done;
        spr.texture = v.symbolTexture(`comet:${c.cx}`);
        v.bus.emit({ type: 'coinValue', index: i, total, cx: c.cx });
        v.fx.burst({
          x,
          y: y + st.dy,
          count: big ? 34 : 14,
          colors: [0xfff3a0, 0xffd32a, 0xffffff],
          kind: 'spark',
          speed: [120, big ? 520 : 360],
          life: [0.3, 0.8],
          size: [0.15, 0.4],
        });
        await v.anim.tween({
          target: st,
          to: { sx: base * 1.35, sy: base * 1.35 },
          duration: 0.14,
          ease: backOut,
          onUpdate: apply,
        }).done;
        await v.anim.tween({
          target: st,
          to: { dy: 0, sx: base, sy: base },
          duration: big ? 0.6 : 0.45,
          ease: bounceOutEase,
          onUpdate: apply,
        }).done;
        if (big) {
          v.fx.shockwave(x, y, 0xffd32a, 360, 0.5);
          v.fx.lightBurst(x, y, 0xfff3a0, 380, 0.6);
          v.shake(12);
          v.punch(0.04);
        } else {
          v.shake(5);
        }
        spr.destroy();
        this.setCell(c.reel, c.row, `comet:${c.cx}`);
      }),
    );
    await v.anim.wait(0.2).done;
  }

  // ------------------------------------------------------------------ Multi
  /**
   * Los Multi se cargan, lanzan un rayo a cada moneda y las monedas cambian a su valor multiplicado.
   */
  async multiplyCoins(
    multis: readonly { reel: number; row: number; value: number }[],
    coins: readonly CoinCell[],
    factor: number,
  ): Promise<void> {
    const v = this.v;
    const a = v.anim;
    v.bus.emit({ type: 'multiCharge', factor });
    for (const m of multis) {
      const { x, y } = center(m.reel, m.row);
      v.fx.glow(x, y, CELL * 2.2, 0xff3d71, 0.9);
      v.fx.lightBurst(x, y, 0xff3d71, 420, 0.7);
    }
    // Carga: los Multi laten.
    const ms = multis.map((m) => {
      const s = v.symbolSprite(`multi:${m.value}`);
      const { x, y } = center(m.reel, m.row);
      s.position.set(x, y);
      v.effectLayer.addChild(s);
      this.setCell(m.reel, m.row, '');
      return { s, m, base: s.scale.x };
    });
    await a.value({
      from: 0,
      to: 1,
      duration: 0.6,
      onValue: (k) => {
        for (const o of ms)
          o.s.scale.set(o.base * (1 + 0.35 * Math.sin(k * Math.PI * 3) * (1 - k * 0.3)));
        v.shake(2 * k);
      },
    }).done;
    // Rayos hacia cada moneda.
    const beams = new Graphics();
    beams.blendMode = 'add';
    v.effectLayer.addChild(beams);
    await a.value({
      from: 0,
      to: 1,
      duration: 0.35,
      ease: cubicOut,
      onValue: (k) => {
        beams.clear();
        for (const o of ms) {
          const p0 = center(o.m.reel, o.m.row);
          for (const c of coins) {
            const p1 = center(c.reel, c.row);
            beams
              .moveTo(p0.x, p0.y)
              .lineTo(p0.x + (p1.x - p0.x) * k, p0.y + (p1.y - p0.y) * k)
              .stroke({ color: 0xff7aa2, width: 10 * (1 - k * 0.5), alpha: 0.9 });
          }
        }
      },
    }).done;
    v.bus.emit({ type: 'multiApply', factor });
    v.fx.flash(0xff3d71, 0.4, 0.5);
    v.shake(18);
    v.punch(0.06);
    for (const c of coins) {
      const { x, y } = center(c.reel, c.row);
      this.setCell(c.reel, c.row, `comet:${c.cx * factor}`);
      v.fx.shockwave(x, y, 0xff3d71, 300, 0.45);
      v.fx.burst({
        x,
        y,
        count: 22,
        colors: [0xff3d71, 0xffd32a, 0xffffff],
        kind: 'spark',
        speed: [150, 460],
        life: [0.3, 0.8],
        size: [0.15, 0.45],
      });
    }
    await a.tween({ target: beams, to: { alpha: 0 }, duration: 0.3 }).done;
    beams.destroy();
    for (const o of ms) {
      o.s.destroy();
      this.setCell(o.m.reel, o.m.row, `multi:${o.m.value}`);
    }
    await a.wait(0.25).done;
  }

  // ------------------------------------------------------------------ Colector
  /**
   * Cada moneda vuela en arco hasta el Colector dejando estela; el contador del Colector sube con cada
   * impacto y termina con un estallido. `format` convierte cx acumulados en el texto del contador.
   */
  async collectCoins(
    collector: { reel: number; row: number },
    coins: readonly CoinCell[],
    format: (cx: number) => string,
  ): Promise<void> {
    const v = this.v;
    const a = v.anim;
    const target = center(collector.reel, collector.row);
    const ordered = [...coins].sort((p, q) => p.reel - q.reel || p.row - q.row);
    const total = ordered.length;
    v.bus.emit({ type: 'collectStart', coins: total });
    v.fx.glow(target.x, target.y, CELL * 2.4, 0x00e5ff, 0.9);
    v.fx.lightBurst(target.x, target.y, 0x00e5ff, 460, 0.8);

    const col = v.symbolSprite('collector');
    col.position.set(target.x, target.y);
    v.effectLayer.addChild(col);
    this.setCell(collector.reel, collector.row, '');
    const colBase = col.scale.x;

    const counter = new Text({
      text: format(0),
      style: {
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '900',
        fontSize: 46,
        fill: 0xfff3a0,
        stroke: { color: 0x002630, width: 8 },
        dropShadow: { color: 0x000000, blur: 6, distance: 3, alpha: 0.7, angle: Math.PI / 2 },
      },
    });
    counter.anchor.set(0.5);
    counter.position.set(target.x, Math.max(40, target.y - CELL * 0.62));
    v.effectLayer.addChild(counter);

    let sum = 0;
    await Promise.all(
      ordered.map(async (c, i) => {
        if (!(await a.wait(i * 0.2).done)) return;
        const from = center(c.reel, c.row);
        const id = v.grid[c.reel]?.[c.row] || `comet:${c.cx}`;
        const spr = v.symbolSprite(id);
        spr.position.set(from.x, from.y);
        v.effectLayer.addChild(spr);
        const base = spr.scale.x;
        // Control del arco por encima de ambos puntos.
        const cx = (from.x + target.x) / 2;
        const cy = Math.min(from.y, target.y) - CELL * 1.2;
        await a.value({
          from: 0,
          to: 1,
          duration: 0.5,
          ease: cubicIn,
          onValue: (t) => {
            const u = 1 - t;
            spr.x = u * u * from.x + 2 * u * t * cx + t * t * target.x;
            spr.y = u * u * from.y + 2 * u * t * cy + t * t * target.y;
            spr.scale.set(base * (1 + 0.3 * Math.sin(t * Math.PI) - 0.45 * t));
            spr.rotation = t * 6;
            if (Math.random() < 0.6)
              v.fx.burst({
                x: spr.x,
                y: spr.y,
                count: 2,
                colors: [0xffd32a, 0xfff3a0],
                kind: 'spark',
                speed: [10, 60],
                life: [0.2, 0.45],
                size: [0.12, 0.3],
              });
          },
        }).done;
        spr.destroy();
        sum += c.cx;
        counter.text = format(sum);
        counter.scale.set(1.35);
        col.scale.set(colBase * 1.2);
        v.bus.emit({ type: 'collectHit', index: i, total });
        v.fx.burst({
          x: target.x,
          y: target.y,
          count: 14,
          colors: [0x00e5ff, 0xffd32a, 0xffffff],
          kind: 'spark',
          speed: [120, 380],
          life: [0.25, 0.6],
          size: [0.15, 0.35],
        });
        v.shake(4 + Math.min(10, i * 2));
        void a.tween({ target: counter.scale, to: { x: 1, y: 1 }, duration: 0.25, ease: backOut });
        void a.tween({
          target: col.scale,
          to: { x: colBase, y: colBase },
          duration: 0.25,
          ease: backOut,
        });
      }),
    );
    // Estallido final.
    v.bus.emit({ type: 'collectDone', cx: sum });
    v.fx.shockwave(target.x, target.y, 0x00e5ff, 620, 0.7);
    v.fx.lightBurst(target.x, target.y, 0xfff3a0, 620, 0.9);
    v.fx.flash(0x00e5ff, 0.45, 0.55);
    v.fx.coinRain(30);
    v.shake(26);
    v.punch(0.1);
    await a.value({
      from: 0,
      to: 1,
      duration: 0.7,
      onValue: (k) => {
        const p = 1 + 0.6 * Math.sin(Math.min(1, k * 1.8) * Math.PI) * (1 - k * 0.5);
        counter.scale.set(p);
        col.scale.set(colBase * (1 + 0.15 * Math.sin(k * Math.PI)));
      },
    }).done;
    await a.wait(0.4).done;
    counter.destroy();
    col.destroy();
    this.setCell(collector.reel, collector.row, 'collector');
  }

  /** Cartel de respin: "RESPIN" cae, golpe y desaparece. */
  async respinCard(index: number): Promise<void> {
    const v = this.v;
    const a = v.anim;
    v.bus.emit({ type: 'respin', index });
    const t = new Text({
      text: index > 1 ? `RESPIN ×${index}` : 'RESPIN',
      style: {
        fontFamily: 'system-ui, sans-serif',
        fontWeight: '900',
        fontSize: 120,
        fill: 0xe0ffff,
        stroke: { color: 0x003040, width: 14 },
        dropShadow: { color: 0x00e5ff, blur: 18, distance: 0, alpha: 0.9 },
      },
    });
    t.anchor.set(0.5);
    t.position.set(WORLD / 2, WORLD / 2);
    t.scale.set(3);
    t.alpha = 0;
    v.effectLayer.addChild(t);
    await a.tween({ target: t, to: { alpha: 1 }, duration: 0.1 }).done;
    await a.tween({ target: t.scale, to: { x: 1, y: 1 }, duration: 0.35, ease: backOut }).done;
    v.fx.shockwave(WORLD / 2, WORLD / 2, 0x00e5ff, 700, 0.6);
    v.shake(16);
    await a.wait(0.45).done;
    await a.parallel([
      a.tween({ target: t, to: { alpha: 0 }, duration: 0.25 }),
      a.tween({ target: t.scale, to: { x: 1.4, y: 1.4 }, duration: 0.25, ease: quadIn }),
    ]);
    t.destroy();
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

    // 1) Anticipación: las pilas se cargan de energía, vibran cada vez más y se elevan un poco (toman impulso).
    v.bus.emit({ type: 'stackAnticipate' });
    for (const s of before) {
      const top = Math.max(0, s.top);
      const bottom = Math.min(ROWS - 1, s.bottom);
      v.fx.glow(s.reel * CELL + CELL / 2, ((top + bottom + 1) / 2) * CELL, CELL * 2.6, 0xe056fd, 1);
      v.fx.lightBurst(s.reel * CELL + CELL / 2, ((top + bottom + 1) / 2) * CELL, 0xb06cff, 520, 1);
    }
    const restY = new Map(v.tiles.map((t) => [t, t.sprite.y]));
    await a.value({
      from: 0,
      to: 1,
      duration: 0.75,
      onValue: (k) => {
        const amp = k * k;
        const lift = -22 * cubicOut(Math.min(1, k * 1.3));
        for (const t of v.tiles) {
          t.sprite.x = t.reel * CELL + CELL / 2 + Math.sin(k * 110 + t.row * 1.7) * 6 * amp;
          t.sprite.y = (restY.get(t) ?? 0) + lift;
          t.sprite.scale.set(base * (1 + 0.08 * amp * Math.abs(Math.sin(k * 24))));
        }
        if (k > 0.1) v.shake(2 * amp);
        if (Math.random() < 0.35 * k)
          v.fx.burst({
            x: (v.tiles[Math.floor(Math.random() * v.tiles.length)]?.reel ?? 0) * CELL + CELL / 2,
            y: Math.random() * WORLD,
            count: 2,
            colors: [0xe056fd, 0xffffff],
            kind: 'spark',
            speed: [40, 160],
            life: [0.2, 0.5],
            size: [0.1, 0.3],
          });
      },
    }).done;
    for (const t of v.tiles) t.sprite.x = t.reel * CELL + CELL / 2;

    // 2) Caída: cada pila se desploma con aceleración (una tras otra), atraviesa un poco su destino y rebota.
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
    const fallReels = [...stackReels].sort((p, q) => p - q);
    await Promise.all(
      fallReels.map(async (reel, i) => {
        if (i > 0 && !(await a.wait(i * 0.16).done)) return;
        const tiles = v.tiles.filter((t) => t.reel === reel);
        const dist = (rest: number, t0: number): number => rest + shiftOf(reel) * CELL - t0;
        const over = 26;
        await a.value({
          from: 0,
          to: 1,
          duration: 0.34,
          ease: (t) => t * t * t,
          onValue: (k) => {
            for (const t of tiles) {
              const y0 = startY.get(t) ?? 0;
              const d = dist(restY.get(t) ?? 0, y0) + over;
              t.sprite.y = y0 + k * d;
              t.sprite.scale.set(base * (1 - 0.06 * k), base * (1 + 0.22 * k));
            }
          },
        }).done;
        // Impacto de esta pila.
        const af = after.find((x) => x.reel === reel);
        const bottom = af ? Math.min(ROWS - 1, af.bottom) : ROWS - 1;
        const x = reel * CELL + CELL / 2;
        const y = Math.min(WORLD - 12, (bottom + 1) * CELL - 10);
        v.bus.emit({ type: 'stackLand', reels: 1 });
        v.fx.shockwave(x, y - 10, 0xe056fd, 600, 0.65);
        v.fx.lightBurst(x, y, 0xe056fd, 560, 0.8);
        v.fx.burst({
          x,
          y,
          count: 90,
          colors: [0xe056fd, 0xffffff, 0x9b59b6, 0xffd32a],
          speed: [180, 620],
          angle: -Math.PI / 2,
          spread: 3.0,
          life: [0.35, 1.0],
          size: [0.15, 0.45],
          gravity: 700,
        });
        for (const dir of [-1, 1])
          v.fx.burst({
            x: x + dir * CELL * 0.4,
            y,
            count: 24,
            colors: [0xd6b8ff, 0xffffff],
            kind: 'spark',
            speed: [200, 520],
            angle: dir < 0 ? Math.PI : 0,
            spread: 0.6,
            life: [0.25, 0.6],
            size: [0.12, 0.3],
            gravity: 300,
          });
        v.shake(34);
        v.punch(0.1);
        v.fx.flash(0xe056fd, 0.55, 0.5);
        // Rebote: vuelve del sobrepaso con aplastamiento elástico.
        await a.value({
          from: 0,
          to: 1,
          duration: 0.55,
          onValue: (k) => {
            const sp = Math.exp(-6 * k) * Math.cos(k * 22);
            for (const t of tiles) {
              const target = (restY.get(t) ?? 0) + shiftOf(reel) * CELL;
              t.sprite.y = target + over * sp;
              t.sprite.scale.set(base * (1 + 0.1 * sp), base * (1 - 0.18 * sp));
            }
          },
        }).done;
        for (const t of tiles) t.sprite.scale.set(base);
      }),
    );
    v.fx.coinRain(16);

    // 4) Recarga: vuelven a ser nebulosas (misterio) con pulso de luz.
    v.setStacks(after);

    // 5) Extensión (baliza): filas nuevas surgen una a una (su fondo aparece con ellas).
    const known = new Set<string>();
    for (const s of before) {
      for (let r = s.top; r <= s.bottom; r++) known.add(`${s.reel},${r + shiftOf(s.reel)}`);
    }
    const fresh = v.tiles.filter((t) => !known.has(`${t.reel},${t.row}`));
    const pending = new Set(fresh.map((t) => `${t.reel},${t.row}`));
    if (pending.size > 0) v.drawStackBack(after, (r, f) => pending.has(`${r},${f}`));
    if (fresh.length > 0) {
      v.bus.emit({ type: 'stackExtend', rows: fresh.length });
      for (const t of fresh) t.sprite.scale.set(0);
      await Promise.all(
        fresh.map(async (t, i) => {
          if (!(await a.wait(i * 0.14).done)) return;
          const x = t.reel * CELL + CELL / 2;
          const y = (t.row + 0.5) * CELL;
          v.fx.lightBurst(x, Math.max(30, y), 0xe056fd, 380, 0.6);
          pending.delete(`${t.reel},${t.row}`);
          v.drawStackBack(after, (r, f) => pending.has(`${r},${f}`));
          await a.tween({
            target: t.sprite.scale,
            to: { x: base, y: base },
            duration: 0.45,
            ease: backOut,
          }).done;
        }),
      );
      v.drawStackBack(after);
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
