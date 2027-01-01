import { expect, test, type Page, type Route } from '@playwright/test';

const SECRET_KEY = 'LeveIPTV::device::v1';

function encodeSecret(value: string): string {
  const source = encodeURIComponent(value);
  let output = '';
  for (let index = 0; index < source.length; index += 1) {
    output += String.fromCharCode(source.charCodeAt(index) ^ SECRET_KEY.charCodeAt(index % SECRET_KEY.length));
  }
  return Buffer.from(output, 'binary').toString('base64');
}

const STATE = {
  profiles: [
    {
      id: 'real',
      name: 'Provedor',
      kind: 'xtream',
      server: 'http://velho.test',
      username: 'usuario',
      password: encodeSecret('senha'),
      createdAt: 1
    }
  ],
  activeProfileId: 'real',
  prefs: {},
  favorites: [],
  history: [],
  pinHash: null,
  searches: []
};

async function seed(page: Page): Promise<void> {
  await page.addInitScript((payload) => {
    window.localStorage.setItem('leveiptv.state', JSON.stringify(payload));
  }, STATE);
}

function json(route: Route, body: unknown): Promise<void> {
  return route.fulfill({
    status: 200,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    body: JSON.stringify(body)
  });
}

const account = (expires: number) => ({
  user_info: { auth: 1, status: 'Active', is_trial: '1', exp_date: String(Math.floor(expires / 1000)) }
});

async function openServerDialog(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('.topbar')).toBeVisible();
  await page.getByRole('link', { name: 'Configurações' }).click();
  const row = page.locator('[data-focusable="true"]', { hasText: 'Servidor do provedor' }).first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

test('troca de DNS valida, salva a base resolvida e recarrega', async ({ page }) => {
  await seed(page);
  let catalogActions = 0;
  await page.route('**/player_api.php*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'qualquerdnsok.shop') {
      if (url.searchParams.has('action')) catalogActions += 1;
      return url.searchParams.has('action') ? json(route, []) : json(route, account(Date.now() + 3_600_000));
    }
    if (url.hostname === 'velho.test') {
      return url.searchParams.has('action') ? json(route, []) : json(route, account(Date.now() + 3_600_000));
    }
    return route.abort('failed');
  });

  await openServerDialog(page);
  const dialog = page.getByRole('dialog');
  await dialog.locator('.option', { hasText: 'DNS 2' }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Conectado · DNS 2');
  const row = page.locator('[data-focusable="true"]', { hasText: 'Servidor do provedor' }).first();
  await expect(row).toContainText('DNS 2');
  await expect(row).toContainText('http://qualquerdnsok.shop');
  await expect.poll(() => catalogActions).toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent ?? ''))
    .toContain('Servidor do provedor');

  const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('leveiptv.state') ?? '{}'));
  expect(stored.profiles[0].server).toBe('http://qualquerdnsok.shop');
  expect(stored.activeProfileId).toBe('real');

  await row.click();
  await expect(page.getByRole('dialog').locator('.option', { hasText: 'DNS 2' })).toContainText('responde em');
});

test('falha de CORS mantém o modal e mostra acesso bloqueado', async ({ page }) => {
  await seed(page);
  await page.route('**/player_api.php*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'velho.test') {
      return url.searchParams.has('action') ? json(route, []) : json(route, account(Date.now() + 3_600_000));
    }
    return route.abort('failed');
  });

  await openServerDialog(page);
  const dialog = page.getByRole('dialog');
  await dialog.locator('.option', { hasText: 'DNS 3' }).click();

  const alert = dialog.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Este endereço responde, mas bloqueia o acesso do app. Tente outro DNS.');
  await expect(dialog).toBeVisible();

  const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('leveiptv.state') ?? '{}'));
  expect(stored.profiles[0].server).toBe('http://velho.test');
});

test('timeout mostra a causa e não grava nada', async ({ page }) => {
  await seed(page);
  await page.route('**/player_api.php*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'velho.test') {
      return url.searchParams.has('action') ? json(route, []) : json(route, account(Date.now() + 3_600_000));
    }
    return new Promise<void>(() => undefined);
  });

  await openServerDialog(page);
  const dialog = page.getByRole('dialog');
  await dialog.locator('.option', { hasText: 'DNS 3' }).click();

  await expect(dialog.getByRole('alert')).toContainText('O servidor não respondeu em 6 segundos.', {
    timeout: 12_000
  });
  const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('leveiptv.state') ?? '{}'));
  expect(stored.profiles[0].server).toBe('http://velho.test');
});

test('conta com exp_date no passado mostra Expirada', async ({ page }) => {
  await seed(page);
  await page.route('**/player_api.php*', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('action')) return json(route, []);
    return json(route, account(Date.now() - 60_000));
  });

  await page.goto('/');
  await expect(page.locator('.topbar')).toBeVisible();
  await page.getByRole('link', { name: 'Configurações' }).click();
  const row = page.locator('[data-focusable="true"]', { hasText: 'Status da conta' }).first();
  await expect(row).toBeVisible();
  await row.click();

  await expect(row).toContainText('Expirada', { timeout: 12_000 });
});

test('conta com status diferente de Active mostra Bloqueada', async ({ page }) => {
  await seed(page);
  await page.route('**/player_api.php*', (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.has('action')) return json(route, []);
    return json(route, { user_info: { auth: 1, status: 'Disabled', is_trial: '0' } });
  });

  await page.goto('/');
  await expect(page.locator('.topbar')).toBeVisible();
  await page.getByRole('link', { name: 'Configurações' }).click();
  const row = page.locator('[data-focusable="true"]', { hasText: 'Status da conta' }).first();
  await row.click();

  await expect(row).toContainText('Bloqueada', { timeout: 12_000 });
});
