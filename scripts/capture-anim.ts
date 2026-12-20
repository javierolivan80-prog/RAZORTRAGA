/**
 * Captura determinista de la galería: congela el reloj y avanza el tiempo a pasos fijos → secuencias de PNG
 * idénticas en cada ejecución (hojas de contacto con PIL) + un vídeo .webm en tiempo real.
 * Uso: (npx vite --port 5174 &) ; npm run capture:anim
 */
import { chromium } from 'playwright';

interface Hook {
  freeze(): void;
  advance(dt: number): void;
}
import { mkdirSync } from 'node:fs';

const out = 'docs/anim';
mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://127.0.0.1:5174';
const browser = await chromium.launch();

// 1) Fotogramas deterministas
{
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  await page.goto(`${base}/gallery.html`);
  await page.getByTestId('gallery-status').waitFor();
  await page.evaluate(() => {
    (globalThis as unknown as { __gallery: Hook }).__gallery.freeze();
  });
  const canvas = page.getByTestId('gallery-canvas');
  const step = (dt: number): Promise<void> =>
    page.evaluate((d) => {
      (globalThis as unknown as { __gallery: Hook }).__gallery.advance(d);
    }, dt);

  async function seq(name: string, buttonId: string, frames: number, dt: number): Promise<void> {
    await page.getByTestId(buttonId).click();
    for (let i = 0; i < frames; i++) {
      // 1/60 s por paso; se captura cada `dt` segundos
      const n = Math.round(dt * 60);
      for (let k = 0; k < n; k++) await step(1 / 60);
      await canvas.screenshot({ path: `${out}/${name}-${String(i).padStart(2, '0')}.png` });
    }
  }
  await seq('reel-spin', 'g-reel-spin', 15, 0.25);
  for (let k = 0; k < 120; k++) await step(1 / 60);
  await seq('fx-celebrate', 'g-fx-coinrain', 8, 0.25);
  for (let k = 0; k < 400; k++) await step(1 / 60);
  for (let k = 0; k < 200; k++) await step(1 / 60);
  await seq('seq-reveal', 'g-seq-reveal', 8, 0.13);
  for (let k = 0; k < 120; k++) await step(1 / 60);
  await seq('seq-coinhops', 'g-seq-coinhops', 8, 0.2);
  for (let k = 0; k < 120; k++) await step(1 / 60);
  await seq('seq-collect', 'g-seq-collect-multi', 16, 0.3);
  for (let k = 0; k < 200; k++) await step(1 / 60);
  await seq('seq-descend', 'g-seq-descend', 15, 0.2);
  for (let k = 0; k < 200; k++) await step(1 / 60);
  for (let k = 0; k < 60; k++) await step(1 / 60);
  await seq('sym-showcase', 'g-sym-showcase', 6, 0.35);
  await seq('sym-win', 'g-sym-win-normal', 6, 0.12);
  await seq('sym-wild', 'g-sym-win-wild', 4, 0.2);
  await seq('sym-exit', 'g-sym-exit', 8, 0.15);
  for (let k = 0; k < 60; k++) await step(1 / 60);
  await seq('bonus-intro', 'g-bonus-intro-super', 14, 0.4);
  for (let k = 0; k < 120; k++) await step(1 / 60);
  await seq('bonus-outro', 'g-bonus-outro', 10, 0.4);
  for (let k = 0; k < 300; k++) await step(1 / 60);
  await seq('fx-shockwave', 'g-fx-shockwave', 4, 0.15);
  await seq('fx-lightburst', 'g-fx-lightburst', 4, 0.2);
  await page.close();
}

// 2) Vídeo en tiempo real (webm)
{
  const ctx = await browser.newContext({
    viewport: { width: 800, height: 640 },
    recordVideo: { dir: out, size: { width: 800, height: 640 } },
  });
  const page = await ctx.newPage();
  await page.goto(`${base}/gallery.html`);
  await page.getByTestId('gallery-status').waitFor();
  for (const [id, ms] of [
    ['g-reel-spin', 5000],
    ['g-seq-collect-multi', 8000],
    ['g-seq-descend', 4500],
  ] as const) {
    await page.getByTestId(id).click();
    await page.waitForTimeout(ms);
  }
  const video = page.video();
  await ctx.close();
  await video?.saveAs(`${out}/g1-gallery-reels-fx.webm`);
  await browser.close();
}
