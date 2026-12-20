import { expect, test, type Page } from '@playwright/test';

interface GalleryHook {
  visible(): string[][];
  plans(): string[][];
  log(): string[];
  fxActive(): number;
  animActive(): number;
  freeze(): void;
  advance(dt: number): void;
  events(): string[];
  winActors(): number;
}
declare global {
  interface Window {
    __gallery: GalleryHook;
  }
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

async function open(page: Page, query = ''): Promise<string[]> {
  const errors = collectErrors(page);
  await page.goto(`/gallery.html${query}`);
  await expect(page.getByTestId('gallery-status')).toHaveText('Listo.');
  return errors;
}

const runs = async (page: Page): Promise<number> =>
  Number((await page.getByTestId('gallery-status').getAttribute('data-runs')) ?? 0);

test.describe('galería: rodillos', () => {
  test('anticipación: con 2 balizas, los rodillos 4 y 5 entran en tensión uno a uno y paran más tarde', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = await open(page);
    const t0 = Date.now();
    await page.getByTestId('g-reel-spin').click();
    await expect.poll(() => runs(page), { timeout: 20_000 }).toBe(1);
    const normal = Date.now() - t0;
    const t1 = Date.now();
    await page.getByTestId('g-reel-anticipation').click();
    await expect.poll(() => runs(page), { timeout: 30_000 }).toBe(2);
    const anticip = Date.now() - t1;
    const log = await page.evaluate(() => window.__gallery.log());
    const at = (e: string): number => log.indexOf(e);
    expect(at('anticipation:3')).toBeGreaterThan(at('stop:2'));
    expect(at('stop:3')).toBeGreaterThan(at('anticipation:3'));
    expect(at('anticipation:4')).toBeGreaterThan(at('stop:3'));
    expect(at('stop:4')).toBeGreaterThan(at('anticipation:4'));
    expect(log.filter((e) => e.startsWith('anticipation'))).toHaveLength(2);
    // Las balizas y el resto del plan aterrizan igual: la anticipación no cambia el resultado.
    const vis = await page.evaluate(() => window.__gallery.visible());
    const plans = await page.evaluate(() => window.__gallery.plans());
    expect(vis).toEqual(plans);
    expect(vis[0]?.[1]).toBe('beacon');
    expect(vis[2]?.[3]).toBe('beacon');
    // El último rodillo gira 2,2 s más (1,1 s por cada rodillo en anticipación) que en un giro normal.
    expect(anticip - normal).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
  });

  test('giro completo repetido 4 veces: aterriza exactamente en el plan, sin errores', async ({
    page,
  }) => {
    const errors = await open(page);
    for (let i = 1; i <= 4; i++) {
      await page.getByTestId('g-reel-spin').click();
      await expect(page.getByTestId('gallery-status')).toContainText('terminado', {
        timeout: 15_000,
      });
      expect(await runs(page)).toBe(i);
      const { visible, plans } = await page.evaluate(() => ({
        visible: window.__gallery.visible(),
        plans: window.__gallery.plans(),
      }));
      expect(visible).toEqual(plans);
      const log = await page.evaluate(() => window.__gallery.log());
      // Cada rodillo acelera y se detiene una vez, en orden (parada individual escalonada).
      expect(log.filter((l) => l.startsWith('stop'))).toEqual([
        'stop:0',
        'stop:1',
        'stop:2',
        'stop:3',
        'stop:4',
      ]);
      expect(log.filter((l) => l.startsWith('accel'))).toHaveLength(5);
    }
    expect(errors).toEqual([]);
  });

  test('los rodillos se mueven realmente durante el giro (no es estático) y paran escalonados', async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() => {
      window.__gallery.freeze();
    });
    const advance = (seconds: number): Promise<void> =>
      page.evaluate(
        (n) => {
          for (let i = 0; i < n; i++) window.__gallery.advance(1 / 60);
        },
        Math.round(seconds * 60),
      );
    const stopCount = (): Promise<number> =>
      page.evaluate(() => window.__gallery.log().filter((l) => l.startsWith('stop')).length);
    await page.getByTestId('g-reel-spin').click();
    await advance(0.5);
    const mid = await page.evaluate(() => window.__gallery.visible());
    // En pleno giro los sprites no están alineados en celdas: la lectura "visible" queda incompleta.
    expect(mid.flat().filter((s) => s === '').length).toBeGreaterThan(5);
    expect(await stopCount()).toBe(0);
    await advance(1.3);
    const some = await stopCount();
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(5);
    await advance(4);
    expect(await stopCount()).toBe(5);
    await expect(page.getByTestId('gallery-status')).toContainText('terminado');
  });

  test('parada individual y parada rápida terminan en el resultado correcto', async ({ page }) => {
    const errors = await open(page);
    for (const id of ['g-reel-stop-individual', 'g-reel-skip', 'g-reel-skip']) {
      await page.getByTestId(id).click();
      await expect(page.getByTestId('gallery-status')).toContainText('terminado', {
        timeout: 15_000,
      });
      const { visible, plans } = await page.evaluate(() => ({
        visible: window.__gallery.visible(),
        plans: window.__gallery.plans(),
      }));
      expect(visible).toEqual(plans);
    }
    expect(errors).toEqual([]);
  });

  test('movimiento reducido: resultado inmediato y mismos eventos', async ({ page }) => {
    await open(page, '?motion=reduce');
    await page.getByTestId('g-reel-spin').click();
    await expect(page.getByTestId('gallery-status')).toContainText('terminado', { timeout: 3000 });
    const { visible, plans, log } = await page.evaluate(() => ({
      visible: window.__gallery.visible(),
      plans: window.__gallery.plans(),
      log: window.__gallery.log(),
    }));
    expect(visible).toEqual(plans);
    expect(log.filter((l) => l.startsWith('stop'))).toHaveLength(5);
  });

  test('calidad baja y velocidad ×2 también aterrizan bien', async ({ page }) => {
    const errors = await open(page, '?quality=low');
    await page.getByTestId('g-speed').selectOption('2');
    await page.getByTestId('g-reel-spin').click();
    await expect(page.getByTestId('gallery-status')).toContainText('terminado', {
      timeout: 15_000,
    });
    expect(await page.evaluate(() => window.__gallery.visible())).toEqual(
      await page.evaluate(() => window.__gallery.plans()),
    );
    expect(errors).toEqual([]);
  });
});

test.describe('galería: efectos', () => {
  const fxButtons = [
    'g-fx-particles',
    'g-fx-flash',
    'g-fx-glow',
    'g-fx-shockwave',
    'g-fx-lightburst',
    'g-fx-shake',
    'g-fx-coinrain',
  ];

  test('cada efecto se repite 3 veces sin errores y se limpia por completo', async ({ page }) => {
    const errors = await open(page);
    for (const id of fxButtons) {
      for (let i = 0; i < 3; i++) await page.getByTestId(id).click();
      await expect(page.getByTestId('gallery-status')).toContainText('terminado');
    }
    // Todo efecto termina: no quedan partículas ni animaciones vivas (sin fugas).
    await expect
      .poll(
        () => page.evaluate(() => window.__gallery.fxActive() + window.__gallery.animActive()),
        { timeout: 10_000 },
      )
      .toBe(0);
    expect(errors).toEqual([]);
  });

  test('efectos durante un giro no rompen el aterrizaje', async ({ page }) => {
    const errors = await open(page);
    await page.getByTestId('g-reel-spin').click();
    await page.getByTestId('g-fx-particles').click();
    await page.getByTestId('g-fx-shake').click();
    await page.getByTestId('g-fx-flash').click();
    await expect
      .poll(
        () =>
          page.evaluate(() => window.__gallery.log().filter((l) => l.startsWith('stop')).length),
        { timeout: 15_000 },
      )
      .toBe(5);
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              JSON.stringify(window.__gallery.visible()) ===
              JSON.stringify(window.__gallery.plans()),
          ),
        { timeout: 5000 },
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });

  test('todos los botones de la galería están conectados a una animación real (auditoría)', async ({
    page,
  }) => {
    test.setTimeout(400_000);
    await open(page);
    await page.getByTestId('g-speed').selectOption('2');
    const ids = await page
      .locator('button[data-testid^="g-"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    expect(ids.length).toBeGreaterThanOrEqual(10);
    for (const id of ids) {
      const before = await runs(page);
      await page.getByTestId(id ?? '').click();
      await expect.poll(() => runs(page), { timeout: 40_000 }).toBe(before + 1);
    }
  });
});

test.describe('galería: secuencias dramáticas', () => {
  const seqButtons = [
    'g-seq-reveal',
    'g-seq-coinhops',
    'g-seq-coins',
    'g-seq-multi',
    'g-seq-collect',
    'g-seq-collect-multi',
    'g-seq-respin',
    'g-seq-descend',
    'g-seq-fs-spin',
    'g-seq-extend',
    'g-seq-multiplier',
  ];

  test('cada secuencia termina, se puede repetir y no deja objetos vivos ni errores', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = await open(page);
    await page.getByTestId('g-speed').selectOption('2');
    for (const id of seqButtons) {
      for (let i = 0; i < 2; i++) {
        const before = await runs(page);
        await page.getByTestId(id).click();
        await expect.poll(() => runs(page), { timeout: 40_000 }).toBe(before + 1);
      }
    }
    await expect
      .poll(
        () => page.evaluate(() => window.__gallery.fxActive() + window.__gallery.animActive()),
        {
          timeout: 10_000,
        },
      )
      .toBe(0);
    expect(errors).toEqual([]);
  });

  test('el revelado deja el símbolo correcto; monedas, Multi y Colector muestran sus valores', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    await page.getByTestId('g-speed').selectOption('2');
    await page.getByTestId('g-seq-reveal').click();
    await expect(page.getByTestId('gallery-status')).toContainText('seq-reveal: terminado', {
      timeout: 30_000,
    });
    const vis = await page.evaluate(() => window.__gallery.visible());
    const cells: [number, number][] = [
      [0, 1],
      [1, 2],
      [2, 0],
      [3, 3],
      [4, 4],
    ];
    const symbols = new Set(cells.map(([r, f]) => vis[r]?.[f]));
    expect(symbols.size).toBe(1);
    expect(['star', 'planet', 'rocket', 'comet']).toContain([...symbols][0]);
    await page.getByTestId('g-seq-collect-multi').click();
    await expect(page.getByTestId('gallery-status')).toContainText('seq-collect-multi: terminado', {
      timeout: 60_000,
    });
    const ev = await page.evaluate(() => window.__gallery.events());
    // 6 monedas: 6 valores, 6 impactos en el Colector, un Multi y un cierre.
    expect(ev.filter((e) => e === 'coinValue')).toHaveLength(6);
    expect(ev.filter((e) => e === 'multiApply')).toHaveLength(1);
    expect(ev.filter((e) => e === 'collectHit')).toHaveLength(6);
    expect(ev.filter((e) => e === 'collectDone')).toHaveLength(1);
    // Las monedas quedan con su valor ×3 dentro de la celda y el Colector vuelve a su sitio.
    const after = await page.evaluate(() => window.__gallery.visible());
    expect(after[0]?.[0]).toBe('comet:300');
    expect(after[0]?.[3]).toBe('comet:6000');
    expect(after[2]?.[1]).toBe('multi:3');
    expect(after[4]?.[2]).toBe('collector');
    expect(errors).toEqual([]);
  });
});

test.describe('galería: tirada de Free Spins (orden de las "?")', () => {
  test('recarga → caída → suspense → revelado, en ese orden y sin restos', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await open(page);
    await page.getByTestId('g-speed').selectOption('2');
    await page.getByTestId('g-seq-fs-spin').click();
    await expect(page.getByTestId('gallery-status')).toContainText('seq-fs-spin: terminado', {
      timeout: 60_000,
    });
    const ev = await page.evaluate(() => window.__gallery.events());
    const at = (t: string): number => ev.indexOf(t);
    // Las pilas vuelven a ser "?" antes de bajar; bajan antes del suspense; el volteo llega al final.
    expect(at('stackRecharge')).toBeGreaterThanOrEqual(0);
    expect(at('stackRecharge')).toBeLessThan(at('stackAnticipate'));
    expect(at('stackAnticipate')).toBeLessThan(at('stackLand'));
    expect(ev.lastIndexOf('stackLand')).toBeLessThan(at('suspenseStart'));
    expect(at('suspenseStart')).toBeLessThan(at('suspenseBeat'));
    expect(ev.lastIndexOf('suspenseBeat')).toBeLessThan(at('revealCell'));
    // 2 pilas (4 + 3 celdas visibles tras bajar) → 7 volteos y un golpe premium al final.
    expect(ev.filter((e) => e === 'stackLand')).toHaveLength(2);
    expect(ev.filter((e) => e === 'revealCell')).toHaveLength(7);
    expect(ev.filter((e) => e === 'revealSlam')).toHaveLength(1);
    expect(ev.lastIndexOf('revealCell')).toBeLessThan(at('revealSlam'));
    const vis = await page.evaluate(() => window.__gallery.visible());
    for (let f = 1; f <= 4; f++) expect(vis[1]?.[f]).toBe('void');
    for (let f = 2; f <= 4; f++) expect(vis[3]?.[f]).toBe('void');
    // La fila que la pila deja libre muestra el símbolo real, no una "?".
    expect(vis[1]?.[0]).toBe('gear');
    expect(vis[3]?.[1]).toBe('moon');
    await expect
      .poll(
        () => page.evaluate(() => window.__gallery.fxActive() + window.__gallery.animActive()),
        { timeout: 10_000 },
      )
      .toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('galería: símbolos', () => {
  const symButtons = [
    'g-sym-showcase',
    'g-sym-win-normal',
    'g-sym-win-wild',
    'g-sym-win-scatter',
    'g-sym-win-special',
    'g-sym-exit',
  ];

  test('cada estado de símbolo se repite 2 veces sin errores y sin dejar actores', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const errors = await open(page);
    for (const id of symButtons) {
      for (let i = 0; i < 2; i++) {
        const before = await runs(page);
        await page.getByTestId(id).click();
        await expect.poll(() => runs(page), { timeout: 30_000 }).toBe(before + 1);
      }
    }
    await expect
      .poll(
        () => page.evaluate(() => window.__gallery.fxActive() + window.__gallery.animActive()),
        {
          timeout: 10_000,
        },
      )
      .toBe(0);
    expect(await page.evaluate(() => window.__gallery.winActors())).toBe(0);
    // Tras repetir, la rejilla vuelve a mostrar todos los símbolos del escaparate.
    const vis = await page.evaluate(() => window.__gallery.visible().flat());
    expect(vis.every((s) => s !== '')).toBe(true);
    expect(errors).toEqual([]);
  });

  test('los símbolos premiados se animan de verdad (actores vivos y distintos símbolos)', async ({
    page,
  }) => {
    await open(page);
    await page.getByTestId('g-sym-win-normal').click();
    await expect.poll(() => page.evaluate(() => window.__gallery.winActors())).toBeGreaterThan(4);
    await expect(page.getByTestId('gallery-status')).toContainText('sym-win-normal: terminado', {
      timeout: 15_000,
    });
  });
});

test.describe('galería: bonus', () => {
  test('activación, modo bonus y cierre: terminan, se repiten y no dejan nada vivo', async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const errors = await open(page);
    await page.getByTestId('g-speed').selectOption('2');
    for (const id of ['g-bonus-intro', 'g-bonus-intro-super', 'g-bonus-hud', 'g-bonus-outro']) {
      for (let i = 0; i < 2; i++) {
        const before = await runs(page);
        await page.getByTestId(id).click();
        await expect.poll(() => runs(page), { timeout: 60_000 }).toBe(before + 1);
      }
    }
    await expect
      .poll(
        () => page.evaluate(() => window.__gallery.fxActive() + window.__gallery.animActive()),
        {
          timeout: 15_000,
        },
      )
      .toBe(0);
    const ev = await page.evaluate(() => window.__gallery.events());
    expect(ev.filter((e) => e === 'bonusTitleLand').length).toBeGreaterThan(20);
    expect(ev.filter((e) => e === 'countDone')).toHaveLength(2);
    expect(errors).toEqual([]);
  });
});
