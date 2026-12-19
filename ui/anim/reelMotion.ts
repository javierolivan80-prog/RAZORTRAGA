/**
 * Movimiento analítico de un rodillo (puro, sin Pixi). La posición `p(t)` se expresa en celdas a lo largo de una
 * secuencia continua de símbolos; el rodillo parte en p=0 y termina en p=-D (D entero), donde la tira real queda
 * alineada con `stops[r]`. Las velocidades son continuas en todos los empalmes (sin tirones).
 *
 *  accel : v = vmax·smoothstep(t/a)        → dist = vmax·a·(u³ − u⁴/2)
 *  cruise: v = vmax
 *  decel : v = vmax·(1−u)²                 → dist = vmax·d·(1 − (1−u)³)/3
 *  bounce: p = −D − overshoot·sin(πu)      (el rodillo se pasa y vuelve; v=0 en ambos extremos)
 */
export interface ReelMotionConfig {
  /** Celdas por segundo en crucero. */
  maxSpeed: number;
  accelTime: number;
  decelTime: number;
  /** Celdas que se pasa al parar antes de volver. */
  overshoot: number;
  bounceTime: number;
  /** Recorrido mínimo (celdas) para que siempre haya sensación de giro. */
  minTravel: number;
}

export type ReelPhase = 'accel' | 'cruise' | 'decel' | 'bounce' | 'done';

export class ReelMotion {
  /** Celdas recorridas (entero ≥ 1). */
  readonly travel: number;
  /** Velocidad efectiva de crucero (celdas/s), ajustada para que el recorrido sea entero. */
  readonly vEff: number;
  readonly cruiseTime: number;
  /** Instante (s) en que empieza el rebote (impacto de parada). */
  readonly impactTime: number;
  readonly totalTime: number;

  constructor(
    readonly cfg: ReelMotionConfig,
    cruiseTime: number,
  ) {
    if (cfg.maxSpeed <= 0 || cfg.accelTime <= 0 || cfg.decelTime <= 0 || cfg.bounceTime <= 0) {
      throw new RangeError('ReelMotionConfig inválida');
    }
    this.cruiseTime = Math.max(0, cruiseTime);
    const k = cfg.accelTime / 2 + this.cruiseTime + cfg.decelTime / 3;
    const raw = cfg.maxSpeed * k;
    this.travel = Math.max(1, Math.round(Math.max(raw, cfg.minTravel)));
    this.vEff = this.travel / k;
    this.impactTime = cfg.accelTime + this.cruiseTime + cfg.decelTime;
    this.totalTime = this.impactTime + cfg.bounceTime;
  }

  phase(t: number): ReelPhase {
    const a = this.cfg.accelTime;
    if (t < a) return 'accel';
    if (t < a + this.cruiseTime) return 'cruise';
    if (t < this.impactTime) return 'decel';
    if (t < this.totalTime) return 'bounce';
    return 'done';
  }

  /** Distancia recorrida (celdas, ≥ 0) hasta el instante t, sin el rebote. */
  distance(t: number): number {
    const { accelTime: a, decelTime: d } = this.cfg;
    const v = this.vEff;
    if (t <= 0) return 0;
    if (t < a) {
      const u = t / a;
      return v * a * (u * u * u - (u * u * u * u) / 2);
    }
    const accelDist = (v * a) / 2;
    if (t < a + this.cruiseTime) return accelDist + v * (t - a);
    const cruiseDist = accelDist + v * this.cruiseTime;
    const td = Math.min(t - a - this.cruiseTime, d);
    const u = td / d;
    return cruiseDist + (v * d * (1 - Math.pow(1 - u, 3))) / 3;
  }

  /** Posición p(t) en celdas (decrece de 0 a −travel; el rebote se pasa y vuelve). */
  position(t: number): number {
    if (t >= this.totalTime) return -this.travel;
    if (t >= this.impactTime) {
      const u = (t - this.impactTime) / this.cfg.bounceTime;
      return -this.travel - this.cfg.overshoot * Math.sin(Math.PI * u);
    }
    return -this.distance(t);
  }

  /** Velocidad (celdas/s, ≥ 0) del avance; en el rebote se devuelve 0 (no hay desenfoque). */
  speed(t: number): number {
    const { accelTime: a, decelTime: d } = this.cfg;
    const v = this.vEff;
    if (t <= 0) return 0;
    if (t < a) {
      const u = t / a;
      return v * (3 * u * u - 2 * u * u * u);
    }
    if (t < a + this.cruiseTime) return v;
    if (t < this.impactTime) {
      const u = (t - a - this.cruiseTime) / d;
      return v * (1 - u) * (1 - u);
    }
    return 0;
  }
}

/** Módulo positivo. */
export const mod = (a: number, n: number): number => ((a % n) + n) % n;

/**
 * Símbolo que se ve en el índice absoluto `j` de la secuencia del giro.
 *  - j ∈ [0, rows): símbolos visibles antes del giro.
 *  - resto: la tira real, alineada para que la ventana final [−travel, −travel+rows) sea `strip[stop+f]`.
 */
export function symbolAt(
  j: number,
  oldWindow: readonly string[],
  strip: readonly string[],
  stop: number,
  travel: number,
): string {
  if (j >= 0 && j < oldWindow.length) return oldWindow[j] ?? 'dust';
  return strip[mod(j + travel + stop, strip.length)] ?? 'dust';
}
