import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { Animator } from '../ui/anim/animator.ts';
import { EASINGS, backOut, bounceOutEase, cubicOut, elasticOut } from '../ui/anim/easing.ts';
import { DEFAULT_ANIM_CONFIG } from '../ui/anim/config.ts';
import { EventBus } from '../ui/anim/events.ts';
import { ReelMotion, mod, symbolAt } from '../ui/anim/reelMotion.ts';

const step = (a: Animator, seconds: number, dt = 1 / 60): void => {
  for (let t = 0; t < seconds - 1e-9; t += dt) a.update(dt);
};

describe('easing', () => {
  it('todas empiezan en 0 y terminan en 1', () => {
    for (const [name, f] of Object.entries(EASINGS)) {
      expect(f(0), `${name}(0)`).toBeCloseTo(0, 9);
      expect(f(1), `${name}(1)`).toBeCloseTo(1, 9);
    }
  });
  it('las monótonas no decrecen', () => {
    for (const name of [
      'linear',
      'smoothstep',
      'quadIn',
      'quadOut',
      'cubicOut',
      'quartInOut',
      'sineInOut',
      'expoOut',
    ] as const) {
      const f = EASINGS[name];
      let prev = -1;
      for (let i = 0; i <= 100; i++) {
        const v = f(i / 100);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = v;
      }
    }
  });
  it('back y elastic sobrepasan; bounce rebota', () => {
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => backOut(i / 100)))).toBeGreaterThan(
      1.05,
    );
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => elasticOut(i / 100)))).toBeGreaterThan(
      1.05,
    );
    const b = Array.from({ length: 101 }, (_, i) => bounceOutEase(i / 100));
    expect(b.some((v, i) => i > 0 && v < (b[i - 1] ?? 0))).toBe(true);
    expect(cubicOut(0.5)).toBeCloseTo(0.875, 9);
  });
});

describe('Animator', () => {
  it('interpola con delta time y deja el valor final exacto', () => {
    const a = new Animator();
    const o = { x: 10, y: 0 };
    void a.tween({ target: o, to: { x: 110, y: -5 }, duration: 1 });
    step(a, 0.5);
    expect(o.x).toBeGreaterThan(55);
    expect(o.x).toBeLessThan(65);
    step(a, 1);
    expect(o).toEqual({ x: 110, y: -5 });
    expect(a.activeCount).toBe(0);
  });

  it('es independiente del tamaño del paso (determinista)', () => {
    const run = (dt: number): number => {
      const a = new Animator();
      const o = { v: 0 };
      void a.tween({ target: o, to: { v: 100 }, duration: 2, ease: cubicOut });
      step(a, 1, dt);
      return o.v;
    };
    expect(run(1 / 30)).toBeCloseTo(run(1 / 240), 0);
  });

  it('delay, timeScale y secuencia en orden', async () => {
    const a = new Animator();
    const log: string[] = [];
    const o = { v: 0 };
    const seq = a.sequence([
      () => a.tween({ target: o, to: { v: 1 }, duration: 0.2, onComplete: () => log.push('A') }),
      () => a.wait(0.1),
      () =>
        a.tween({
          target: o,
          to: { v: 2 },
          duration: 0.2,
          delay: 0.1,
          onComplete: () => log.push('B'),
        }),
    ]);
    a.timeScale = 2;
    for (let i = 0; i < 120; i++) {
      a.update(1 / 60);
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(await seq).toBe(true);
    expect(log).toEqual(['A', 'B']);
    expect(o.v).toBe(2);
  });

  it('paralelo: termina cuando acaba la más larga', async () => {
    const a = new Animator();
    const o = { a: 0, b: 0 };
    const p = a.parallel([
      a.tween({ target: o, to: { a: 1 }, duration: 0.2 }),
      a.tween({ target: o, to: { b: 1 }, duration: 0.6 }),
    ]);
    step(a, 0.3);
    expect(o.a).toBe(1);
    expect(o.b).toBeLessThan(1);
    step(a, 0.5);
    expect(await p).toBe(true);
    expect(o.b).toBe(1);
  });

  it('cancelar: resuelve done=false, no aplica más cambios y detiene la secuencia', async () => {
    const a = new Animator();
    const o = { v: 0 };
    const h = a.tween({ target: o, to: { v: 100 }, duration: 1, tag: 'x' });
    const seq = a.sequence([() => h, () => a.tween({ target: o, to: { v: -1 }, duration: 1 })]);
    step(a, 0.3);
    const mid = o.v;
    expect(a.cancelTag('x')).toBe(1);
    expect(await h.done).toBe(false);
    expect(await seq).toBe(false);
    step(a, 2);
    expect(o.v).toBe(mid);
    expect(h.state).toBe('cancelled');
    expect(a.activeCount).toBe(0);
  });

  it('prioridades: cancelBelow y finishAll', async () => {
    const a = new Animator();
    const lo = { v: 0 };
    const hi = { v: 0 };
    const hLo = a.tween({ target: lo, to: { v: 1 }, duration: 5, priority: 1 });
    const hHi = a.tween({ target: hi, to: { v: 1 }, duration: 5, priority: 10 });
    expect(a.cancelBelow(5)).toBe(1);
    expect(await hLo.done).toBe(false);
    a.finishAll();
    expect(await hHi.done).toBe(true);
    expect(hi.v).toBe(1);
  });

  it('cue ejecuta el callback en su instante', () => {
    const a = new Animator();
    const calls: number[] = [];
    let t = 0;
    a.cue(0.5, () => calls.push(t));
    for (let i = 0; i < 60; i++) {
      t += 1 / 60;
      a.update(1 / 60);
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]).toBeGreaterThanOrEqual(0.5 - 1 / 60);
    expect(calls[0]).toBeLessThanOrEqual(0.5 + 2 / 60);
  });

  it('clear libera todo y valida entradas', async () => {
    const a = new Animator();
    const hs = Array.from({ length: 50 }, () => a.wait(10));
    a.clear();
    expect(a.activeCount).toBe(0);
    expect((await Promise.all(hs.map((h) => h.done))).every((v) => !v)).toBe(true);
    expect(() => a.wait(-1)).toThrow(RangeError);
    expect(() => a.wait(NaN)).toThrow(RangeError);
    a.update(NaN);
  });
});

describe('ReelMotion', () => {
  const cfg = DEFAULT_ANIM_CONFIG.reels;

  it('recorrido entero, empieza parado y termina exactamente en −travel', () => {
    const m = new ReelMotion(cfg, 0.7);
    expect(Number.isInteger(m.travel)).toBe(true);
    expect(m.position(0)).toBeCloseTo(0, 12);
    expect(m.position(m.totalTime)).toBe(-m.travel);
    expect(m.position(m.totalTime + 5)).toBe(-m.travel);
    expect(m.speed(0)).toBe(0);
    expect(m.speed(m.impactTime + 0.01)).toBe(0);
  });

  it('fases en orden y velocidad continua (sin tirones) en los empalmes', () => {
    const m = new ReelMotion(cfg, 0.8);
    const order: string[] = [];
    for (let t = 0; t <= m.totalTime + 0.1; t += 0.005) {
      const ph = m.phase(t);
      if (order.at(-1) !== ph) order.push(ph);
    }
    expect(order).toEqual(['accel', 'cruise', 'decel', 'bounce', 'done']);
    let prev = m.speed(0);
    for (let t = 0.001; t < m.impactTime; t += 0.001) {
      const v = m.speed(t);
      expect(Math.abs(v - prev)).toBeLessThan(m.vEff * 0.02);
      prev = v;
    }
    // velocidad ≈ derivada de la posición
    for (const t of [0.1, 0.3, 0.9, m.impactTime - 0.1]) {
      const num = (m.position(t) - m.position(t + 1e-4)) / 1e-4;
      expect(num).toBeCloseTo(m.speed(t), 1);
    }
  });

  it('aceleración y frenada progresivas: la velocidad sube y baja de forma monótona', () => {
    const m = new ReelMotion(cfg, 0.8);
    let prev = 0;
    for (let t = 0; t <= cfg.accelTime; t += 0.005) {
      expect(m.speed(t)).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = m.speed(t);
    }
    expect(m.speed(cfg.accelTime)).toBeCloseTo(m.vEff, 6);
    prev = m.vEff;
    for (let t = cfg.accelTime + 0.8; t <= m.impactTime; t += 0.005) {
      expect(m.speed(t)).toBeLessThanOrEqual(prev + 1e-9);
      prev = m.speed(t);
    }
    expect(m.speed(m.impactTime)).toBeCloseTo(0, 9);
  });

  it('rebote: se pasa y vuelve sin salirse más de `overshoot`', () => {
    const m = new ReelMotion(cfg, 0.5);
    let minP = Infinity;
    for (let t = m.impactTime; t <= m.totalTime; t += 0.002) minP = Math.min(minP, m.position(t));
    expect(minP).toBeLessThan(-m.travel - cfg.overshoot * 0.95);
    expect(minP).toBeGreaterThanOrEqual(-m.travel - cfg.overshoot - 1e-9);
  });

  it('la posición nunca avanza hacia atrás antes del impacto', () => {
    const m = new ReelMotion(cfg, 0.6);
    let prev = 0;
    for (let t = 0; t <= m.impactTime; t += 0.002) {
      const p = m.position(t);
      expect(p).toBeLessThanOrEqual(prev + 1e-9);
      prev = p;
    }
  });

  it('propiedad: para cualquier tira, stop y crucero, la ventana final == tira[stop+f] (sin cortes)', () => {
    void fc.assert(
      fc.property(
        fc.integer({ min: 12, max: 300 }),
        fc.integer({ min: 0, max: 10_000 }),
        fc.double({ min: 0, max: 3, noNaN: true }),
        fc.integer({ min: 1, max: 40 }),
        (n, stopRaw, cruise, speed) => {
          const strip = Array.from({ length: n }, (_, i) => `s${i}`);
          const stop = stopRaw % n;
          const m = new ReelMotion({ ...cfg, maxSpeed: speed }, cruise);
          const old = ['o0', 'o1', 'o2', 'o3', 'o4'];
          const finalP = m.position(m.totalTime);
          for (let f = 0; f < 5; f++) {
            expect(symbolAt(finalP + f, old, strip, stop, m.travel)).toBe(strip[mod(stop + f, n)]);
          }
          // Al empezar se ve la ventana vieja exacta.
          for (let f = 0; f < 5; f++)
            expect(symbolAt(0 + f, old, strip, stop, m.travel)).toBe(old[f]);
          expect(m.travel).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('el rodillo tiene continuidad visual: ningún índice se salta al pasar de ventana vieja a tira', () => {
    const strip = Array.from({ length: 90 }, (_, i) => `s${i}`);
    const m = new ReelMotion(cfg, 0.5);
    const old = ['o0', 'o1', 'o2', 'o3', 'o4'];
    // En todo instante, los índices absolutos visibles son consecutivos y cada uno tiene un símbolo definido.
    for (let t = 0; t <= m.totalTime; t += 0.01) {
      const p = m.position(t);
      const j0 = Math.floor(p);
      for (let k = -1; k <= 5; k++) expect(symbolAt(j0 + k, old, strip, 3, m.travel)).toBeTruthy();
    }
  });

  it('rechaza configuraciones inválidas', () => {
    expect(() => new ReelMotion({ ...cfg, maxSpeed: 0 }, 1)).toThrow(RangeError);
    expect(() => new ReelMotion({ ...cfg, decelTime: -1 }, 1)).toThrow(RangeError);
  });
});

describe('EventBus', () => {
  it('entrega eventos tipados, permite desuscribir y limpiar', () => {
    const bus = new EventBus();
    const got: number[] = [];
    const off = bus.on('reelStop', (e) => got.push(e.reel));
    bus.emit({ type: 'reelStop', reel: 2, symbols: [] });
    bus.emit({ type: 'spinStart', reels: 5 });
    off();
    bus.emit({ type: 'reelStop', reel: 3, symbols: [] });
    expect(got).toEqual([2]);
    bus.on('spinStart', () => undefined);
    expect(bus.count('spinStart')).toBe(1);
    bus.clear();
    expect(bus.count('spinStart')).toBe(0);
  });
});
