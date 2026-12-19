/**
 * Texturas procedurales de efectos (generadas por código, sin archivos externos → 100 % originales).
 */
import { Texture } from 'pixi.js';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');
  return [c, ctx];
}

export interface FxTextures {
  readonly dot: Texture;
  readonly spark: Texture;
  readonly coin: Texture;
  readonly ring: Texture;
  readonly rays: Texture;
  readonly streak: Texture;
  readonly vignette: Texture;
  readonly square: Texture;
}

export function createFxTextures(): FxTextures {
  const dot = (() => {
    const [c, ctx] = canvas(64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return Texture.from(c);
  })();
  const spark = (() => {
    const [c, ctx] = canvas(64, 64);
    ctx.translate(32, 32);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 5 : 30;
      const a = (Math.PI * i) / 4;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    return Texture.from(c);
  })();
  const coin = (() => {
    const [c, ctx] = canvas(64, 64);
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd32a';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#b8860b';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(32, 32, 16, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff3a0';
    ctx.stroke();
    return Texture.from(c);
  })();
  const ring = (() => {
    const [c, ctx] = canvas(256, 256);
    const g = ctx.createRadialGradient(128, 128, 96, 128, 128, 126);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return Texture.from(c);
  })();
  const rays = (() => {
    const [c, ctx] = canvas(256, 256);
    ctx.translate(128, 128);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 128, a - 0.07, a + 0.07);
      ctx.closePath();
      ctx.fill();
    }
    return Texture.from(c);
  })();
  const streak = (() => {
    const [c, ctx] = canvas(16, 128);
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(6, 0, 4, 128);
    return Texture.from(c);
  })();
  const vignette = (() => {
    const [c, ctx] = canvas(256, 256);
    const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,12,0.65)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return Texture.from(c);
  })();
  const square = (() => {
    const [c, ctx] = canvas(8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 8, 8);
    return Texture.from(c);
  })();
  return { dot, spark, coin, ring, rays, streak, vignette, square };
}
