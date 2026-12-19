/**
 * Motor de animaciones basado en delta time. Puro TypeScript (sin Pixi ni DOM): testeable con vitest.
 *
 *  - `tween`  : interpola propiedades numéricas de un objeto.
 *  - `wait`   : espera en tiempo de animación (respeta timeScale).
 *  - `cue`    : ejecuta un callback en un instante (sincronía con audio/FX).
 *  - `sequence` / `parallel`: composición.
 *  - Cancelación segura: `done` se resuelve con `false` (nunca queda una promesa colgada).
 *  - Prioridades y `finishAll` para el modo "acelerar".
 */
import { linear, type Ease } from './easing.ts';

export interface TweenOptions<T extends object> {
  target: T;
  to: { [K in keyof T as T[K] extends number ? K : never]?: number };
  /** Segundos de animación (antes de aplicar timeScale). */
  duration: number;
  delay?: number;
  ease?: Ease;
  tag?: string;
  priority?: number;
  onStart?: () => void;
  onUpdate?: (progress: number) => void;
  onComplete?: () => void;
}

export type HandleState = 'pending' | 'running' | 'completed' | 'cancelled';

export interface Handle {
  /** `true` si terminó, `false` si se canceló. */
  readonly done: Promise<boolean>;
  readonly state: HandleState;
  cancel(): void;
  /** Salta al final aplicando el valor final (y ejecutando onComplete). */
  finish(): void;
}

interface Item {
  tag: string | undefined;
  priority: number;
  delay: number;
  elapsed: number;
  duration: number;
  started: boolean;
  state: HandleState;
  /** Se llama con progreso eased en [0,1] (puede sobrepasar con back/elastic). */
  apply(p: number): void;
  onStart?: (() => void) | undefined;
  onComplete?: (() => void) | undefined;
  onUpdate?: ((p: number) => void) | undefined;
  ease: Ease;
  resolve(v: boolean): void;
  handle: Handle;
}

export class Animator {
  timeScale = 1;
  private items: Item[] = [];

  get activeCount(): number {
    return this.items.length;
  }

  private create(opts: {
    duration: number;
    delay?: number | undefined;
    ease?: Ease | undefined;
    tag?: string | undefined;
    priority?: number | undefined;
    apply: (p: number) => void;
    onStart?: (() => void) | undefined;
    onUpdate?: ((p: number) => void) | undefined;
    onComplete?: (() => void) | undefined;
  }): Handle {
    if (!(opts.duration >= 0) || !Number.isFinite(opts.duration)) {
      throw new RangeError(`Duración inválida: ${opts.duration}`);
    }
    let resolve: (v: boolean) => void = () => undefined;
    const done = new Promise<boolean>((r) => {
      resolve = r;
    });
    const item: Item = {
      tag: opts.tag,
      priority: opts.priority ?? 0,
      delay: opts.delay ?? 0,
      elapsed: 0,
      duration: opts.duration,
      started: false,
      state: 'pending',
      apply: opts.apply,
      onStart: opts.onStart,
      onComplete: opts.onComplete,
      onUpdate: opts.onUpdate,
      ease: opts.ease ?? linear,
      resolve,
      handle: undefined as unknown as Handle,
    };
    item.handle = {
      done,
      get state() {
        return item.state;
      },
      cancel: () => {
        this.cancelItem(item);
      },
      finish: () => {
        this.finishItem(item);
      },
    };
    this.items.push(item);
    return item.handle;
  }

  /** Interpola propiedades numéricas de `target` desde su valor actual (al empezar) hasta `to`. */
  tween<T extends object>(o: TweenOptions<T>): Handle {
    const from: Partial<Record<keyof T, number>> = {};
    const keys = Object.keys(o.to) as (keyof T)[];
    return this.create({
      duration: o.duration,
      delay: o.delay,
      ease: o.ease,
      tag: o.tag,
      priority: o.priority,
      onStart: () => {
        for (const k of keys) from[k] = o.target[k] as unknown as number;
        o.onStart?.();
      },
      apply: (p) => {
        for (const k of keys) {
          const a = from[k] ?? 0;
          const b = (o.to as unknown as Partial<Record<keyof T, number>>)[k] ?? a;
          (o.target as Record<keyof T, number>)[k] = a + (b - a) * p;
        }
      },
      onUpdate: o.onUpdate,
      onComplete: o.onComplete,
    });
  }

  /** Anima un valor escalar con un callback (útil para contadores y movimientos calculados). */
  value(o: {
    from: number;
    to: number;
    duration: number;
    ease?: Ease;
    delay?: number;
    tag?: string;
    priority?: number;
    onValue: (v: number) => void;
    onComplete?: () => void;
  }): Handle {
    return this.create({
      duration: o.duration,
      delay: o.delay,
      ease: o.ease,
      tag: o.tag,
      priority: o.priority,
      apply: (p) => {
        o.onValue(o.from + (o.to - o.from) * p);
      },
      onComplete: o.onComplete,
    });
  }

  wait(seconds: number, opts: { tag?: string; priority?: number } = {}): Handle {
    return this.create({
      duration: seconds,
      tag: opts.tag,
      priority: opts.priority,
      apply: () => undefined,
    });
  }

  /** Ejecuta `fn` tras `delay` segundos (sincronía con audio/FX). */
  cue(delay: number, fn: () => void, opts: { tag?: string; priority?: number } = {}): Handle {
    return this.create({
      duration: 0,
      delay,
      tag: opts.tag,
      priority: opts.priority,
      apply: () => undefined,
      onComplete: fn,
    });
  }

  /** Ejecuta pasos en orden. Si se cancela una de las animaciones, la secuencia se detiene. */
  async sequence(steps: readonly (() => Handle | Promise<boolean>)[]): Promise<boolean> {
    for (const step of steps) {
      const r = step();
      const ok = await ('done' in r ? r.done : r);
      if (!ok) return false;
    }
    return true;
  }

  /** Espera a que terminen todas. `true` si ninguna fue cancelada. */
  async parallel(handles: readonly Handle[]): Promise<boolean> {
    const res = await Promise.all(handles.map((h) => h.done));
    return res.every(Boolean);
  }

  update(dt: number): void {
    if (!(dt >= 0) || !Number.isFinite(dt)) return;
    const step = dt * this.timeScale;
    // Copia: los callbacks pueden añadir/cancelar animaciones.
    for (const item of [...this.items]) {
      if (item.state === 'completed' || item.state === 'cancelled') continue;
      let remaining = step;
      if (item.delay > 0) {
        const used = Math.min(item.delay, remaining);
        item.delay -= used;
        remaining -= used;
        if (item.delay > 0) continue;
      }
      if (!item.started) {
        item.started = true;
        item.state = 'running';
        item.onStart?.();
      }
      item.elapsed += remaining;
      const done = item.elapsed >= item.duration;
      const u = item.duration === 0 ? 1 : Math.min(1, item.elapsed / item.duration);
      item.apply(done ? 1 : item.ease(u));
      if (!done) item.onUpdate?.(u);
      if (done) this.completeItem(item);
    }
    this.items = this.items.filter((i) => i.state === 'pending' || i.state === 'running');
  }

  private completeItem(item: Item): void {
    if (item.state === 'completed' || item.state === 'cancelled') return;
    item.state = 'completed';
    item.onUpdate?.(1);
    item.onComplete?.();
    item.resolve(true);
  }

  private cancelItem(item: Item): void {
    if (item.state === 'completed' || item.state === 'cancelled') return;
    item.state = 'cancelled';
    item.resolve(false);
  }

  private finishItem(item: Item): void {
    if (item.state === 'completed' || item.state === 'cancelled') return;
    if (!item.started) {
      item.started = true;
      item.onStart?.();
    }
    item.apply(1);
    this.completeItem(item);
  }

  cancelTag(tag: string): number {
    let n = 0;
    for (const i of this.items) {
      if (i.tag === tag && i.state !== 'cancelled' && i.state !== 'completed') {
        this.cancelItem(i);
        n++;
      }
    }
    this.items = this.items.filter((i) => i.state === 'pending' || i.state === 'running');
    return n;
  }

  /** Cancela todo lo de prioridad estrictamente inferior a `priority`. */
  cancelBelow(priority: number): number {
    let n = 0;
    for (const i of this.items) {
      if (i.priority < priority && i.state !== 'cancelled' && i.state !== 'completed') {
        this.cancelItem(i);
        n++;
      }
    }
    this.items = this.items.filter((i) => i.state === 'pending' || i.state === 'running');
    return n;
  }

  /** Completa inmediatamente (valor final) todo lo de prioridad ≤ `maxPriority`. */
  finishAll(maxPriority = Infinity): void {
    for (const i of [...this.items]) if (i.priority <= maxPriority) this.finishItem(i);
    this.items = this.items.filter((i) => i.state === 'pending' || i.state === 'running');
  }

  /** Cancela todo y libera referencias. */
  clear(): void {
    for (const i of this.items) this.cancelItem(i);
    this.items = [];
  }
}
