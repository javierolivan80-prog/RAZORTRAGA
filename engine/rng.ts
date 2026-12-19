/**
 * Generadores de números aleatorios inyectables.
 * - `CryptoRng`: para el juego real (crypto.getRandomValues).
 * - `Xoshiro128ss`: PRNG con semilla para tests y simulaciones (reproducible).
 */

export interface Rng {
  /** Entero uniforme en [0, 2^32). */
  nextUint32(): number;
}

/** SplitMix32: expande una semilla de 32 bits al estado de xoshiro. */
function splitmix32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** xoshiro128** (Blackman & Vigna). Periodo 2^128 − 1. */
export class Xoshiro128ss implements Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: number) {
    const sm = splitmix32(seed);
    this.a = sm();
    this.b = sm();
    this.c = sm();
    this.d = sm();
    if ((this.a | this.b | this.c | this.d) === 0) this.a = 1;
  }

  nextUint32(): number {
    const t = this.b << 9;
    let r = Math.imul(this.b, 5);
    r = Math.imul((r << 7) | (r >>> 25), 9);
    this.c ^= this.a;
    this.d ^= this.b;
    this.b ^= this.c;
    this.a ^= this.d;
    this.c ^= t;
    this.d = (this.d << 11) | (this.d >>> 21);
    return r >>> 0;
  }
}

/** RNG criptográfico con búfer, para la partida en el navegador. */
export class CryptoRng implements Rng {
  private readonly buf = new Uint32Array(256);
  private idx = 256;

  nextUint32(): number {
    if (this.idx >= this.buf.length) {
      globalThis.crypto.getRandomValues(this.buf);
      this.idx = 0;
    }
    const v = this.buf[this.idx];
    this.idx++;
    return v ?? 0;
  }
}

/** Entero uniforme en [0, n) sin sesgo de módulo (rechazo). */
export function randInt(rng: Rng, n: number): number {
  if (!Number.isInteger(n) || n <= 0 || n > 0x100000000) {
    throw new RangeError(`randInt: n inválido (${n})`);
  }
  const limit = 0x100000000 - (0x100000000 % n);
  for (;;) {
    const x = rng.nextUint32();
    if (x < limit) return x % n;
  }
}
