import { describe, expect, it } from 'vitest';
import { familyOf, idlePose, landScale, winPose } from '../ui/anim/symbolMotion.ts';
import { GAME_CONFIG } from '../config/game.ts';

const ids = GAME_CONFIG.symbols.map((s) => s.id);

describe('movimiento por símbolo', () => {
  it('todos los símbolos del juego tienen familia y poses finitas y acotadas', () => {
    for (const id of ids) {
      expect(familyOf(id)).toBeTruthy();
      for (let t = 0; t < 10; t += 0.07) {
        for (const p of [idlePose(id, t, 1.3), winPose(id, t, 0.4)]) {
          for (const v of Object.values(p)) expect(Number.isFinite(v)).toBe(true);
          expect(p.sx).toBeGreaterThan(0.5);
          expect(p.sx).toBeLessThan(1.7);
          expect(p.sy).toBeGreaterThan(0.5);
          expect(p.sy).toBeLessThan(1.7);
          expect(Math.abs(p.dy)).toBeLessThan(40);
          expect(p.glow).toBeGreaterThanOrEqual(0);
          expect(p.glow).toBeLessThanOrEqual(1.0001);
        }
      }
    }
  });

  it('familias: wild, scatter, misterio, premio y normales son distintas', () => {
    expect(familyOf('void')).toBe('wild');
    expect(familyOf('beacon')).toBe('scatter');
    expect(familyOf('beaconPrime')).toBe('scatter');
    expect(familyOf('nebula')).toBe('mystery');
    expect(familyOf('comet')).toBe('prize');
    expect(familyOf('rocket')).toBe('normal');
    expect(familyOf('dust')).toBe('filler');
  });

  it('cada símbolo normal tiene un gesto de premio propio (no el mismo efecto genérico)', () => {
    const normals = ids.filter((id) => familyOf(id) === 'normal');
    expect(normals.length).toBe(8);
    const sig = new Set(
      normals.map((id) =>
        [0.11, 0.23, 0.37, 0.52].map((t) => JSON.stringify(winPose(id, t))).join('|'),
      ),
    );
    expect(sig.size).toBe(normals.length);
  });

  it('el premio es claramente más enérgico que el reposo', () => {
    for (const id of ids.filter((i) => familyOf(i) !== 'filler')) {
      let idle = 0;
      let win = 0;
      for (let t = 0; t < 4; t += 0.05) {
        const a = idlePose(id, t);
        const b = winPose(id, t);
        idle += Math.abs(a.sx - 1) + Math.abs(a.dy) / 100 + a.glow * 0.1;
        win += Math.abs(b.sx - 1) + Math.abs(b.dy) / 100 + b.glow * 0.1;
      }
      expect(win, id).toBeGreaterThan(idle);
    }
  });

  it('el aterrizaje hace squash y se asienta en 1', () => {
    expect(landScale(0).sx).toBeGreaterThan(1);
    expect(landScale(0).sy).toBeLessThan(1);
    expect(landScale(0.6)).toEqual({ sx: 1, sy: 1 });
    expect(Math.abs(landScale(0.45).sy - 1)).toBeLessThan(0.01);
  });
});
