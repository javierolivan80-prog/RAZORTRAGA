import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const read = (p: string): string => readFileSync(join(root, p), 'utf8');

describe('una única fuente de aleatoriedad', () => {
  it('el motor no usa Math.random ni crypto fuera de engine/rng.ts', () => {
    for (const f of readdirSync(join(root, 'engine'))) {
      if (!f.endsWith('.ts') || f === 'rng.ts') continue;
      const src = read(`engine/${f}`);
      expect(src, f).not.toMatch(/Math\.random/);
      expect(src, f).not.toMatch(/getRandomValues|randomUUID/);
    }
  });

  it('el controlador decide con un solo `rng` y nunca con Math.random', () => {
    const main = read('ui/main.ts');
    expect(main).not.toMatch(/Math\.random\(/);
    // Un único RNG de juego (crypto o xoshiro con semilla); el simulador del menú usa el suyo, aparte.
    expect(main.match(/const rng: Rng =/g)).toHaveLength(1);
    expect(main.match(/new CryptoRng\(/g)).toHaveLength(1);
    // Todas las rondas y la sesión restaurada usan ese rng.
    expect(main).toMatch(/new GameSession\(game, rng, startBalance\)/);
    expect(main).toMatch(/GameSession\.restore\(game, rng,/);
    expect(main).not.toMatch(/playRound\(game, rng/);
  });

  it('la lógica de presentación no genera resultados', () => {
    for (const f of ['ui/logic.ts', 'ui/sequences.ts', 'ui/reels.ts']) {
      expect(read(f), f).not.toMatch(/\b(playRound|pickWeighted|spinReels)\(/);
    }
  });
});
