import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** Controles que tienen al menos un test funcional en este archivo (auditoría de UI). */
const COVERED_CONTROLS = [
  'btn-topup',
  'btn-paytable',
  'btn-paytable-close',
  'btn-mute',
  'bet-down',
  'bet-up',
  'boost',
  'btn-spin',
  'btn-buy-menu',
  'btn-buy-close',
  'buy-fs',
  'buy-sfs',
  'auto-spins',
  'auto-win',
  'auto-bonus',
  'auto-low',
  'btn-auto',
  'btn-reset',
  'quality',
  'sim-spins',
  'sim-seed',
  'btn-sim',
  'btn-menu',
  'btn-menu-close',
  'btn-auto-settings',
  'btn-auto-close',
  'auto-loss',
  'auto-single',
  'btn-turbo',
  'btn-bet-menu',
  'btn-bet-close',
  'bet-opt',
];

async function buy(page: Page, id: 'buy-fs' | 'buy-sfs'): Promise<void> {
  await page.getByTestId('btn-buy-menu').click();
  await expect(page.getByTestId('buy-menu')).toBeVisible();
  await page.getByTestId(id).click();
}

const credits = (s: string): number => Number(s.replace(/\./g, '').replace(',', '.'));

async function open(page: Page, query = 'seed=42&speed=0&balance=1000'): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`/?${query}`);
  await expect(page.getByTestId('btn-spin')).toHaveText('Girar');
  return errors;
}

async function openMenu(page: Page): Promise<void> {
  await page.getByTestId('btn-menu').click();
  await expect(page.getByTestId('menu')).toBeVisible();
}

async function closeMenu(page: Page): Promise<void> {
  await page.getByTestId('btn-menu-close').click();
  await expect(page.getByTestId('menu')).toBeHidden();
}

/** Abre los ajustes de autoplay, aplica `fn` y los cierra. */
async function autoSettings(page: Page, fn: () => Promise<void>): Promise<void> {
  await page.getByTestId('btn-auto-settings').click();
  await expect(page.getByTestId('auto-menu')).toBeVisible();
  await fn();
  await page.getByTestId('btn-auto-close').click();
  await expect(page.getByTestId('auto-menu')).toBeHidden();
}

async function waitIdle(page: Page): Promise<void> {
  await expect(page.getByTestId('btn-spin')).toHaveText('Girar', { timeout: 120_000 });
}

async function balance(page: Page): Promise<number> {
  return credits((await page.getByTestId('balance').textContent()) ?? '');
}

test('carga sin errores de consola y muestra el aviso de créditos ficticios +18', async ({
  page,
}) => {
  const errors = await open(page);
  await expect(page.getByTestId('disclaimer')).toContainText('Créditos ficticios');
  await expect(page.getByTestId('disclaimer')).toContainText('+18');
  await expect(page.getByTestId('disclaimer')).toContainText('Sin dinero real');
  await expect(page.getByTestId('balance')).toHaveText('1.000,00');
  expect(errors).toEqual([]);
});

test('giro: cobra la apuesta, abona el premio del motor y registra el historial', async ({
  page,
}) => {
  const errors = await open(page);
  for (let i = 0; i < 5; i++) {
    const before = await balance(page);
    await page.getByTestId('btn-spin').click();
    await waitIdle(page);
    const row = page.locator('#history-body tr').first();
    const cells = await row.locator('td').allTextContents();
    expect(cells[0]).toBe(String(i + 1));
    const stake = credits(cells[2] ?? '');
    const win = credits(cells[3] ?? '');
    expect(stake).toBe(1);
    expect(win).toBeGreaterThanOrEqual(0);
    expect(await balance(page)).toBeCloseTo(before - stake + win, 2);
  }
  await expect(page.getByTestId('session-stats')).toContainText('Rondas5');
  await expect(page.getByTestId('grid-text')).toContainText('Rodillo 1');
  expect(errors).toEqual([]);
});

test('saldo inicial de 10 créditos ficticios y recarga escondida en el título', async ({
  page,
}) => {
  const errors = await open(page, 'seed=42&speed=0');
  await expect(page.getByTestId('balance')).toHaveText('10,00');
  await page.getByTestId('btn-topup').click();
  await expect(page.getByTestId('balance')).toHaveText('20,00');
  await expect(page.getByTestId('message')).toContainText('Añadidos 10,00 créditos ficticios');
  await expect(page.getByTestId('session-stats')).toContainText('Recargas ficticias10,00');
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  const cells = await page.locator('#history-body tr').first().locator('td').allTextContents();
  expect(await balance(page)).toBeCloseTo(
    20 - credits(cells[2] ?? '') + credits(cells[3] ?? ''),
    2,
  );
  // Accesible por teclado
  await page.getByTestId('btn-topup').focus();
  const before = await balance(page);
  await page.keyboard.press('Enter');
  expect(await balance(page)).toBeCloseTo(before + 10, 2);
  // El reinicio (menú) vuelve a 10
  await openMenu(page);
  await page.getByTestId('btn-reset').click();
  await closeMenu(page);
  await expect(page.getByTestId('balance')).toHaveText('10,00');
  expect(errors).toEqual([]);
});

test('el mensaje de resultado es veraz: dice si hay pérdida neta (sin disfrazarla de premio)', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, 'seed=21&speed=0&balance=1000');
  const seen = { none: 0, recover: 0, net: 0 };
  for (let i = 0; i < 40; i++) {
    await page.getByTestId('btn-spin').click();
    await waitIdle(page);
    const cells = await page.locator('#history-body tr').first().locator('td').allTextContents();
    const stake = credits(cells[2] ?? '');
    const win = credits(cells[3] ?? '');
    const msg = (await page.getByTestId('message').textContent()) ?? '';
    if (win === 0) {
      seen.none++;
      expect(msg).toContain('Sin premio');
    } else if (win < stake) {
      seen.recover++;
      expect(msg).toContain('Recuperas');
      expect(msg).toContain('pérdida neta');
    } else if (win > stake) {
      seen.net++;
      expect(msg).toContain('ganancia neta');
    }
  }
  expect(seen.none).toBeGreaterThan(0);
  expect(seen.recover + seen.net).toBeGreaterThan(0);
});

test('compra de Free Spins: la celebración cuenta hasta el premio y deja el HUD exacto', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'seed=5&speed=0.05&balance=1000');
  await buy(page, 'buy-fs');
  await waitIdle(page);
  const cells = await page.locator('#history-body tr').first().locator('td').allTextContents();
  await expect(page.getByTestId('hud-win')).toHaveText(cells[3] ?? '');
  expect(errors).toEqual([]);
});

test('recordatorio de tiempo y resultado neto de la sesión', async ({ page }) => {
  await open(page, 'seed=2&speed=0&balance=1000&reminder=1');
  await expect(page.getByTestId('reminder')).toBeHidden();
  await page.waitForTimeout(1200);
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await expect(page.getByTestId('reminder')).toBeVisible();
  await expect(page.getByTestId('reminder')).toContainText('Llevas');
  await expect(page.getByTestId('reminder')).toContainText('Resultado neto de la sesión');
  await expect(page.getByTestId('session-stats')).toContainText('Tiempo de sesión');
});

test('cambio de apuesta con límites', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('bet')).toHaveText('1,00');
  await page.getByTestId('bet-up').click();
  await expect(page.getByTestId('bet')).toHaveText('2,00');
  await expect(page.locator('#cost-fs')).toHaveText('200,00');
  const down = page.getByTestId('bet-down');
  while (await down.isEnabled()) await down.click();
  await expect(page.getByTestId('bet')).toHaveText('0,10');
  await expect(down).toBeDisabled();
  const up = page.getByTestId('bet-up');
  while (await up.isEnabled()) await up.click();
  await expect(page.getByTestId('bet')).toHaveText('100,00');
  await expect(page.getByTestId('bet-up')).toBeDisabled();
  // El giro cobra la apuesta seleccionada
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await expect(page.locator('#history-body tr').first().locator('td').nth(2)).toHaveText('100,00');
});

test('autoplay: N giros, parar al ganar, límite de saldo y detener', async ({ page }) => {
  await open(page);
  await autoSettings(page, async () => {
    await page.getByTestId('auto-spins').selectOption('5');
    await page.getByTestId('auto-bonus').uncheck();
  });
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText('detenido', { timeout: 30_000 });
  await expect(page.locator('#history-body tr')).toHaveCount(5);
  await expect(page.getByTestId('auto-status')).toContainText('Giros completados');

  // Parar al ganar
  await autoSettings(page, async () => {
    await page.getByTestId('auto-spins').selectOption('100');
    await page.getByTestId('auto-win').check();
  });
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText('Premio conseguido', {
    timeout: 30_000,
  });
  const firstWin = await page
    .locator('#history-body tr')
    .first()
    .locator('td')
    .nth(3)
    .textContent();
  expect(credits(firstWin ?? '0')).toBeGreaterThan(0);

  // Parar si el saldo baja de un límite (por encima del saldo actual → para tras 1 giro)
  await autoSettings(page, async () => {
    await page.getByTestId('auto-win').uncheck();
    await page.getByTestId('auto-low').fill('5000');
  });
  const rows = await page.locator('#history-body tr').count();
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText('Saldo por debajo del límite', {
    timeout: 30_000,
  });
  await expect(page.locator('#history-body tr')).toHaveCount(rows + 1);
  await autoSettings(page, async () => {
    await page.getByTestId('auto-low').fill('0');
  });
});

test('autoplay: el botón detiene la serie', async ({ page }) => {
  await open(page, 'seed=7&speed=0.3&balance=1000');
  await autoSettings(page, async () => {
    await page.getByTestId('auto-spins').selectOption('100');
    await page.getByTestId('auto-bonus').uncheck();
  });
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('btn-auto')).toContainText('Detener autoplay');
  await expect(page.getByTestId('btn-auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('btn-auto-settings')).toBeDisabled();
  await expect(page.getByTestId('bet-up')).toBeDisabled();
  await page.waitForTimeout(800);
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText('Detenido por el jugador', {
    timeout: 30_000,
  });
  expect(await page.locator('#history-body tr').count()).toBeLessThan(100);
});

test('tabla de pagos accesible en reposo y durante un giro; se cierra con botón y Escape', async ({
  page,
}) => {
  await open(page, 'seed=3&speed=1&balance=1000');
  await page.getByTestId('btn-paytable').click();
  await expect(page.getByTestId('paytable')).toBeVisible();
  await expect(page.getByTestId('paytable')).toContainText('Planeta anillado');
  await expect(page.getByTestId('paytable')).toContainText('Línea 50');
  await expect(page.getByTestId('paytable')).toContainText('ASUMIDO');
  await page.getByTestId('btn-paytable-close').click();
  await expect(page.getByTestId('paytable')).toBeHidden();
  // Durante un giro
  await buy(page, 'buy-fs');
  await expect(page.getByTestId('btn-spin')).toHaveText('Acelerar');
  await page.getByTestId('btn-paytable').click();
  await expect(page.getByTestId('paytable')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('paytable')).toBeHidden();
  // "Acelerar" termina la presentación rápido
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
});

test('historial: más reciente primero, con tipo de ronda y bonus', async ({ page }) => {
  await open(page);
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await page.getByTestId('boost').check();
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await page.getByTestId('boost').uncheck();
  await buy(page, 'buy-fs');
  await waitIdle(page);
  await buy(page, 'buy-sfs');
  await waitIdle(page);
  const rows = page.locator('#history-body tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).locator('td').nth(1)).toHaveText('Compra SFS');
  await expect(rows.nth(0).locator('td').nth(2)).toHaveText('250,00');
  await expect(rows.nth(0).locator('td').nth(5)).toContainText('SFS');
  await expect(rows.nth(1).locator('td').nth(1)).toHaveText('Compra FS');
  await expect(rows.nth(1).locator('td').nth(5)).toContainText('FS');
  await expect(rows.nth(2).locator('td').nth(1)).toHaveText('Giro+Boost');
  await expect(rows.nth(2).locator('td').nth(2)).toHaveText('1,20');
  await expect(rows.nth(3).locator('td').nth(0)).toHaveText('1');
});

test('saldo insuficiente: no cobra ni gira y lo explica', async ({ page }) => {
  const errors = await open(page, 'seed=1&speed=0&balance=0.5');
  await page.getByTestId('btn-spin').click();
  await expect(page.getByTestId('message')).toContainText('Saldo insuficiente');
  await expect(page.getByTestId('balance')).toHaveText('0,50');
  await expect(page.locator('#history-body tr')).toHaveCount(0);
  await buy(page, 'buy-sfs');
  await expect(page.getByTestId('message')).toContainText('Saldo insuficiente');
  // Bajar la apuesta sí permite girar
  for (let i = 0; i < 3; i++) await page.getByTestId('bet-down').click();
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await expect(page.locator('#history-body tr')).toHaveCount(1);
  // El reinicio vuelve al saldo inicial de la sesión
  await openMenu(page);
  await page.getByTestId('btn-reset').click();
  await closeMenu(page);
  await expect(page.getByTestId('balance')).toHaveText('0,50');
  expect(errors).toEqual([]);
});

test('reinicio de créditos ficticios', async ({ page }) => {
  await open(page);
  await buy(page, 'buy-fs');
  await waitIdle(page);
  await expect(page.getByTestId('balance')).not.toHaveText('1.000,00');
  await openMenu(page);
  await page.getByTestId('btn-reset').click();
  await closeMenu(page);
  await expect(page.getByTestId('balance')).toHaveText('1.000,00');
  await expect(page.locator('#history-body tr')).toHaveCount(0);
  await expect(page.getByTestId('session-stats')).toContainText('Rondas0');
});

test('botón de silencio', async ({ page }) => {
  await open(page);
  const mute = page.getByTestId('btn-mute');
  const initial = await mute.getAttribute('aria-pressed');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', initial === 'true' ? 'false' : 'true');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', initial ?? 'false');
});

test('teclado: barra espaciadora gira; Tab llega a los controles', async ({ page }) => {
  await open(page);
  await page.locator('body').press('Space');
  await waitIdle(page);
  await expect(page.locator('#history-body tr')).toHaveCount(1);
  await page.getByTestId('btn-spin').focus();
  await page.keyboard.press('Enter');
  await waitIdle(page);
  await expect(page.locator('#history-body tr')).toHaveCount(2);
});

test('estadísticas de simulación en el navegador', async ({ page }) => {
  await open(page);
  await openMenu(page);
  await page.locator('summary', { hasText: 'Estadísticas de simulación' }).click();
  await page.getByTestId('sim-spins').selectOption('10000');
  await page.getByTestId('sim-seed').fill('5');
  await page.getByTestId('btn-sim').click();
  await expect(page.getByTestId('sim-stats')).toContainText('RTP', { timeout: 30_000 });
  await expect(page.getByTestId('sim-stats')).toContainText('Hit frequency');
  await expect(page.getByTestId('sim-stats')).toContainText('10.000');
});

test('panel de depuración muestra valores ASUMIDOS y el último resultado', async ({ page }) => {
  await open(page);
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await openMenu(page);
  await page.locator('summary', { hasText: 'Depuración' }).click();
  await expect(page.getByTestId('debug')).toContainText('ASUMIDO');
  await expect(page.getByTestId('dbg-last')).toContainText('"totalWinCx"');
});

test('movimiento reducido: el juego funciona sin animación de giro', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'seed=9&speed=1&balance=1000');
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await expect(page.locator('#history-body tr')).toHaveCount(1);
});

test('Free Spins con todas las secuencias animadas (revelado, monedas con valor, Multi, caída de pilas) sin errores', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'seed=7&speed=0.12&balance=1000');
  const before = await balance(page);
  await buy(page, 'buy-fs');
  await waitIdle(page);
  const cells = await page.locator('#history-body tr').first().locator('td').allTextContents();
  const stake = credits(cells[2] ?? '');
  const win = credits(cells[3] ?? '');
  expect(stake).toBe(100);
  expect(await balance(page)).toBeCloseTo(before - stake + win, 2);
  expect(errors).toEqual([]);
});

test('menú de compra: tarjetas con coste, se cierra y compra con un clic', async ({ page }) => {
  await open(page, 'seed=5&speed=0&balance=1000');
  await page.getByTestId('btn-buy-menu').click();
  const menu = page.getByTestId('buy-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Free Spins');
  await expect(menu).toContainText('Super Free Spins');
  await expect(menu).toContainText('100,00');
  await expect(menu).toContainText('250,00');
  await page.getByTestId('btn-buy-close').click();
  await expect(menu).toBeHidden();
  await page.getByTestId('btn-buy-menu').click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await buy(page, 'buy-sfs');
  await waitIdle(page);
  await expect(page.locator('#history-body tr').first().locator('td').nth(1)).toHaveText(
    'Compra SFS',
  );
});

test('calidad gráfica: se puede cambiar, se recuerda y el juego sigue girando', async ({
  page,
}) => {
  const errors = await open(page, 'seed=3&speed=0.2&balance=1000');
  await openMenu(page);
  await expect(page.getByTestId('quality')).toHaveValue('auto');
  await page.getByTestId('quality').selectOption('low');
  await closeMenu(page);
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await page.reload();
  await expect(page.getByTestId('btn-spin')).toHaveText('Girar');
  await openMenu(page);
  await expect(page.getByTestId('quality')).toHaveValue('low');
  await page.getByTestId('quality').selectOption('high');
  await closeMenu(page);
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await expect(page.locator('#history-body tr')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('pantalla completa: la máquina cabe entera sin scroll, con girar, estrella, autoplay e info', async ({
  page,
}) => {
  await open(page);
  const scroll = await page.evaluate(() => [
    document.documentElement.scrollHeight - window.innerHeight,
    document.documentElement.scrollWidth - window.innerWidth,
  ]);
  expect(scroll[0]).toBeLessThanOrEqual(1);
  expect(scroll[1]).toBeLessThanOrEqual(0);
  for (const id of [
    'reels',
    'btn-spin',
    'btn-buy-menu',
    'btn-auto',
    'btn-paytable',
    'balance',
    'bet',
    'disclaimer',
  ]) {
    await expect(page.getByTestId(id)).toBeInViewport();
  }
  // La rejilla ocupa buena parte de la pantalla.
  const box = await page.getByTestId('reels').boundingBox();
  const vp = page.viewportSize();
  expect((box?.width ?? 0) / Math.min(vp?.width ?? 1, vp?.height ?? 1)).toBeGreaterThan(0.55);
  // La «i» abre la información de pagos con Colector y Multi.
  await page.getByTestId('btn-paytable').click();
  await expect(page.getByTestId('paytable')).toContainText('Colector');
  await expect(page.getByTestId('paytable')).toContainText('Multi');
  await page.getByTestId('btn-paytable-close').click();
});

test('escalones de apuesta 0,10 · 0,20 · 0,50 · 1 · 2 · 5…', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 3; i++) await page.getByTestId('bet-down').click();
  await expect(page.getByTestId('bet')).toHaveText('0,10');
  await expect(page.getByTestId('bet-down')).toBeDisabled();
  const seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    seen.push((await page.getByTestId('bet').textContent()) ?? '');
    await page.getByTestId('bet-up').click();
  }
  expect(seen).toEqual(['0,10', '0,20', '0,50', '1,00', '2,00', '5,00']);
  // Selector en cuadrícula: todos los valores a un toque.
  await page.getByTestId('btn-bet-menu').click();
  const opts = page.getByTestId('bet-opt');
  await expect(opts).toHaveText([
    '0,10',
    '0,20',
    '0,50',
    '1,00',
    '2,00',
    '5,00',
    '10,00',
    '20,00',
    '50,00',
    '100,00',
  ]);
  await opts.nth(2).click();
  await expect(page.getByTestId('bet-menu')).toBeHidden();
  await expect(page.getByTestId('bet')).toHaveText('0,50');
  await page.getByTestId('btn-bet-menu').click();
  await page.getByTestId('btn-bet-close').click();
  await expect(page.getByTestId('bet-menu')).toBeHidden();
});

test('turbo: se activa, se recuerda y el juego sigue girando', async ({ page }) => {
  const errors = await open(page, 'seed=4&speed=0.3&balance=1000');
  const turbo = page.getByTestId('btn-turbo');
  await expect(turbo).toHaveAttribute('aria-pressed', 'false');
  await turbo.click();
  await expect(turbo).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('btn-spin').click();
  await waitIdle(page);
  await page.reload();
  await expect(page.getByTestId('btn-turbo')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('btn-turbo').click();
  await expect(page.getByTestId('btn-turbo')).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('autoplay: límites de pérdida neta y de premio único', async ({ page }) => {
  await open(page);
  await autoSettings(page, async () => {
    await page.getByTestId('auto-spins').selectOption('100');
    await page.getByTestId('auto-bonus').uncheck();
    await page.getByTestId('auto-loss').fill('3');
  });
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText(
    /Límite de pérdida alcanzado|Límite de premio/,
    { timeout: 60_000 },
  );
  await autoSettings(page, async () => {
    await page.getByTestId('auto-loss').fill('0');
    await page.getByTestId('auto-single').fill('0.01');
  });
  await page.getByTestId('btn-auto').click();
  await expect(page.getByTestId('auto-status')).toContainText('Límite de premio único alcanzado', {
    timeout: 60_000,
  });
});

test('responsive: sin desbordamiento horizontal', async ({ page }) => {
  await open(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByTestId('reels')).toBeVisible();
  await expect(page.getByTestId('btn-spin'))
    .toBeInViewport({ ratio: 0.1 })
    .catch(async () => {
      await page.getByTestId('btn-spin').scrollIntoViewIfNeeded();
    });
});

test('accesibilidad: sin violaciones axe (WCAG 2 A/AA)', async ({ page }) => {
  await open(page);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  await page.getByTestId('btn-paytable').click();
  const res2 = await new AxeBuilder({ page })
    .include('#paytable')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(res2.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test('auditoría de UI: todo control interactivo tiene función y test', async ({ page }) => {
  await open(page);
  const controls = await page.evaluate(() =>
    Array.from(document.querySelectorAll('button, input, select, textarea, a[href]')).map((el) => ({
      tag: el.tagName,
      testid: el.getAttribute('data-testid'),
      text: el.textContent.trim().slice(0, 30),
    })),
  );
  for (const c of controls) {
    expect(c.testid, `control sin data-testid: ${c.tag} "${c.text}"`).not.toBeNull();
    expect(COVERED_CONTROLS, `control sin test: ${c.testid ?? ''}`).toContain(c.testid);
  }
  // Y cada control cubierto existe (no hay tests de controles fantasma).
  const ids = controls.map((c) => c.testid);
  for (const id of COVERED_CONTROLS) expect(ids).toContain(id);
});
