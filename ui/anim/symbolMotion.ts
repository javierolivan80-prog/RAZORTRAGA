/**
 * "Personalidad" de movimiento de cada símbolo, separada del render (funciones puras y testeables).
 * Estados: reposo (idle) y premio (win). Cada familia se mueve distinto:
 *  - normales (planeta, luna, cohete, estrella, cristal, engranaje, antena, cápsula): cada uno con su gesto;
 *  - wild (vacío): vórtice que gira y pulsa; scatter (balizas): flotan y emiten luz;
 *  - misterio (nebulosa): latido; premio (cometa): bota y brilla; relleno (polvo): casi quieto.
 */
import { baseId } from '../symbols.ts';
export type Family = 'normal' | 'filler' | 'wild' | 'mystery' | 'prize' | 'scatter';

export interface Pose {
  /** Escala horizontal/vertical (1 = tamaño base). */
  sx: number;
  sy: number;
  /** Rotación en rad. */
  rot: number;
  /** Desplazamiento vertical en unidades de mundo (px lógicos). */
  dy: number;
  /** Intensidad del brillo trasero 0..1. */
  glow: number;
}

const NORMAL = new Set(['planet', 'moon', 'rocket', 'star', 'shard', 'gear', 'antenna', 'capsule']);

export function familyOf(fullId: string): Family {
  const id = baseId(fullId);
  if (NORMAL.has(id)) return 'normal';
  switch (id) {
    case 'void':
      return 'wild';
    case 'nebula':
      return 'mystery';
    case 'comet':
    case 'collector':
    case 'multi':
      return 'prize';
    case 'beacon':
    case 'beaconPrime':
      return 'scatter';
    default:
      return 'filler';
  }
}

const pose = (p: Partial<Pose> = {}): Pose => ({ sx: 1, sy: 1, rot: 0, dy: 0, glow: 0, ...p });
const sin = Math.sin;
const abs = Math.abs;

/** Pose de reposo (respiración sutil); `phase` desfasa cada celda para que no latan a la vez. */
export function idlePose(id: string, t: number, phase = 0): Pose {
  const x = t + phase;
  switch (baseId(id)) {
    case 'planet':
      return pose({
        rot: 0.05 * sin(x * 0.9),
        sx: 1 + 0.02 * sin(x * 1.4),
        sy: 1 + 0.02 * sin(x * 1.4),
      });
    case 'moon':
      return pose({ rot: 0.07 * sin(x * 1.1), dy: 2 * sin(x * 1.1) });
    case 'rocket':
      return pose({ dy: -4 * sin(x * 2.1), rot: 0.02 * sin(x * 3) });
    case 'star': {
      const k = 1 + 0.05 * sin(x * 3.2);
      return pose({ sx: k, sy: k, glow: 0.15 + 0.15 * sin(x * 3.2) });
    }
    case 'shard':
      return pose({
        glow: 0.2 + 0.2 * sin(x * 2.6),
        sx: 1 + 0.015 * sin(x * 2.6),
        sy: 1 + 0.015 * sin(x * 2.6),
      });
    case 'gear':
      return pose({ rot: x * 0.35 });
    case 'antenna':
      return pose({ dy: -2 * sin(x * 2.4), glow: 0.1 + 0.1 * sin(x * 4.8) });
    case 'capsule':
      return pose({ rot: 0.08 * sin(x * 1.6), sy: 1 + 0.025 * sin(x * 3.2) });
    case 'void':
      return pose({
        rot: 0.1 * sin(x * 1.5),
        sx: 1 + 0.05 * sin(x * 2.2),
        sy: 1 + 0.05 * sin(x * 2.2),
        glow: 0.5 + 0.35 * sin(x * 2.2),
      });
    case 'beacon':
    case 'beaconPrime':
      return pose({ dy: -7 * sin(x * 2), glow: 0.45 + 0.35 * sin(x * 4) });
    case 'nebula': {
      const k = 1 + 0.06 * sin(x * 2.8);
      return pose({ sx: k, sy: k, glow: 0.4 + 0.3 * sin(x * 2.8) });
    }
    case 'comet':
      return pose({ dy: -5 * abs(sin(x * 2.4)), glow: 0.4 + 0.3 * sin(x * 4.8) });
    default:
      return pose();
  }
}

/** Pose de premio (bucle, más enérgica y distinta por símbolo). `t` = segundos desde que empezó el premio. */
export function winPose(id: string, t: number, phase = 0): Pose {
  const x = t + phase * 0.15;
  const pulse = 1 + 0.22 * abs(sin(x * 5.5));
  switch (baseId(id)) {
    case 'planet':
      return pose({ sx: pulse, sy: pulse, rot: 0.25 * sin(x * 4), glow: 0.8 });
    case 'moon':
      return pose({
        sx: 1.12,
        sy: 1.12,
        rot: 0.3 * sin(x * 5),
        dy: -6 * abs(sin(x * 5)),
        glow: 0.7,
      });
    case 'rocket':
      return pose({
        dy: -16 * abs(sin(x * 4.2)),
        rot: 0.1 * sin(x * 30),
        sx: 1.12,
        sy: 1.12 + 0.1 * abs(sin(x * 4.2)),
        glow: 0.8,
      });
    case 'star':
      return pose({
        rot: x * 3.4,
        sx: 1.2 + 0.12 * sin(x * 7),
        sy: 1.2 + 0.12 * sin(x * 7),
        glow: 1,
      });
    case 'shard':
      return pose({
        sx: pulse,
        sy: pulse,
        rot: 0.12 * sin(x * 6),
        glow: 0.6 + 0.4 * abs(sin(x * 9)),
      });
    case 'gear':
      return pose({ rot: x * 5.2, sx: 1.15, sy: 1.15, glow: 0.7 });
    case 'antenna':
      return pose({
        sx: pulse,
        sy: 1 + 0.3 * abs(sin(x * 5.5)),
        dy: -4,
        glow: 0.5 + 0.5 * abs(sin(x * 11)),
      });
    case 'capsule':
      return pose({
        dy: -22 * abs(sin(x * 5)),
        sy: 1 + 0.18 * (1 - abs(sin(x * 5))),
        sx: 1 - 0.08 * (1 - abs(sin(x * 5))),
        rot: 0.12 * sin(x * 5),
        glow: 0.7,
      });
    case 'void':
      return pose({
        rot: 0.22 * sin(x * 6),
        sx: 1.3 + 0.1 * sin(x * 8),
        sy: 1.3 + 0.1 * sin(x * 8),
        glow: 1,
      });
    case 'beacon':
    case 'beaconPrime':
      return pose({ sx: 1.25, sy: 1.25, dy: -10 * sin(x * 4), glow: 0.6 + 0.4 * abs(sin(x * 8)) });
    case 'nebula':
      return pose({ sx: pulse, sy: pulse, rot: x * 1.4, glow: 0.9 });
    case 'comet':
      return pose({
        sx: 1.2 + 0.1 * sin(x * 8),
        sy: 1.2 + 0.1 * sin(x * 8),
        dy: -12 * abs(sin(x * 5)),
        glow: 1,
      });
    default:
      return pose({ sx: pulse, sy: pulse, glow: 0.4 });
  }
}

/** Squash & stretch al aterrizar el rodillo: `t` segundos desde el impacto (0 → pico). */
export function landScale(t: number): { sx: number; sy: number } {
  if (t < 0 || t > 0.5) return { sx: 1, sy: 1 };
  const s = Math.exp(-7 * t) * Math.cos(t * 26);
  return { sx: 1 + 0.08 * s, sy: 1 - 0.12 * s };
}
