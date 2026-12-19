/**
 * Configuración de animaciones. Cambiar velocidades, duraciones o intensidades = cambiar este archivo
 * (o pasar un override), sin tocar el motor matemático ni la lógica de presentación.
 */
import type { ReelMotionConfig } from './reelMotion.ts';

export type Quality = 'high' | 'low';

export interface ReelTimingConfig extends ReelMotionConfig {
  /** Crucero mínimo del primer rodillo (s). */
  minCruise: number;
  /** Retardo de parada entre rodillos consecutivos (s). */
  stagger: number;
  /** Retardo de arranque entre rodillos (s) — 0 = arrancan a la vez. */
  startStagger: number;
  /** Desenfoque vertical máximo (px lógicos). */
  blurMax: number;
  /** Estiramiento vertical máximo de los símbolos a velocidad máxima (0.3 = +30 %). */
  stretchMax: number;
}

export interface FxQualityConfig {
  /** Multiplicador del nº de partículas. */
  particleScale: number;
  /** Tope de partículas vivas simultáneas. */
  maxParticles: number;
  /** ¿Usar BlurFilter (WebGL)? Si no, se sustituye por estiramiento + trazos. */
  blurFilter: boolean;
  /** ¿Rayos de luz y efectos de iluminación pesados? */
  heavyLight: boolean;
}

export interface AnimConfig {
  reels: ReelTimingConfig;
  shakeScale: number;
  quality: Readonly<Record<Quality, FxQualityConfig>>;
}

export const DEFAULT_ANIM_CONFIG: AnimConfig = {
  reels: {
    maxSpeed: 22,
    accelTime: 0.38,
    decelTime: 0.62,
    overshoot: 0.16,
    bounceTime: 0.26,
    minTravel: 12,
    minCruise: 0.45,
    stagger: 0.26,
    startStagger: 0.05,
    blurMax: 9,
    stretchMax: 0.28,
  },
  shakeScale: 1,
  quality: {
    high: { particleScale: 1, maxParticles: 700, blurFilter: true, heavyLight: true },
    low: { particleScale: 0.35, maxParticles: 220, blurFilter: false, heavyLight: false },
  },
};
