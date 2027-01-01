import { expect, test } from '@playwright/test';

test('Entrar com link M3U abre o formulário M3U, não o login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'LeveIPTV' })).toBeVisible();
  await page.locator('[data-focusable="true"]', { hasText: 'Entrar com link M3U' }).click();

  await expect(page.getByRole('heading', { name: 'Link M3U', exact: true })).toBeVisible();
  await expect(page.locator('[aria-label="URL da lista M3U"]')).toBeVisible();
  await expect(page.locator('[aria-label="Nome da lista"]')).toBeVisible();
  await expect(page.locator('[aria-label="URL do EPG (opcional)"]')).toBeVisible();
  await expect(page.locator('[aria-label="Servidor"]')).toHaveCount(0);
  await expect(page.locator('[aria-label="Usuário"]')).toHaveCount(0);
  await expect(page.locator('.chip')).toHaveCount(0);
  await expect(page.locator('.field__value')).toHaveCount(3);

  // Voltar devolve a entrada de login, sem campos residuais do M3U.
  await page.locator('[data-focusable="true"]', { hasText: /^Voltar$/ }).click();
  await expect(page.locator('.field__value')).toHaveCount(2);
  await expect(page.locator('[aria-label="Usuário"]')).toBeVisible();
});

test('Ver demonstração abre a Home e persiste após recarregar', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-focusable="true"]', { hasText: 'Ver demonstração' }).click();
  await expect(page.locator('.hero h1')).toBeVisible();

  await page.reload();
  await expect(page.locator('.hero h1')).toBeVisible();
  await expect(page.locator('[aria-label="Usuário"]')).toHaveCount(0);
});
