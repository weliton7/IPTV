import { expect, test, type Page } from '@playwright/test';

const DEMO_PROFILE = {
  id: 'demo',
  name: 'Demonstração',
  kind: 'm3u' as const,
  demo: true,
  createdAt: 1
};

const STATE = {
  profiles: [DEMO_PROFILE],
  activeProfileId: 'demo',
  prefs: {},
  favorites: [],
  history: [],
  pinHash: null,
  searches: []
};

async function seedDemo(page: Page): Promise<void> {
  await page.addInitScript((payload) => {
    window.localStorage.setItem('leveiptv.state', JSON.stringify(payload));
  }, STATE);
}

test('guia de programação abre pelo botão do canal', async ({ page }) => {
  await seedDemo(page);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();

  await page.locator('[data-focusable="true"]', { hasText: 'TV ao Vivo' }).first().click();
  await expect(page.locator('.channel').first()).toBeVisible();
  await page.locator('.channel__guide').first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.option').first()).toBeVisible();
  await expect(dialog).toContainText(/Já exibido|Em breve|Replay disponível/);
});

test('categoria bloqueada fica marcada e pede PIN depois', async ({ page }) => {
  await seedDemo(page);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();

  await page.getByRole('link', { name: 'Configurações' }).click();
  const row = page.locator('[data-focusable="true"]', { hasText: 'Categorias bloqueadas' }).first();
  await expect(row).toBeVisible();
  await row.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const option = dialog.locator('.option').first();
  await expect(option).toBeVisible();
  await option.click();
  await expect(option).toHaveAttribute('aria-selected', 'true');

  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(row).toContainText('1');
});

test('canal de categoria bloqueada pede PIN antes de abrir', async ({ page }) => {
  await page.addInitScript(
    (payload) => {
      window.localStorage.setItem('leveiptv.state', JSON.stringify(payload));
    },
    { ...STATE, prefs: { parentalEnabled: true, blockedGroups: ['Música'] } }
  );
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();

  await page.locator('[data-focusable="true"]', { hasText: 'TV ao Vivo' }).first().click();
  await page.locator('.channel').first().click();
  await expect(page.getByRole('dialog', { name: 'Controle parental' })).toBeVisible();
});
