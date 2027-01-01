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

const masks = async (page: Page, index: number): Promise<number> => {
  const text = (await page.locator('.field__value').nth(index).textContent()) ?? '';
  return text.match(/●/g)?.length ?? 0;
};

const focusedKey = async (page: Page): Promise<boolean> =>
  page.evaluate(() => document.activeElement?.classList.contains('key') ?? false);

test.describe('onboarding preenchido só com o controle', () => {
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1280, height: 720 },
    { width: 1368, height: 760 }
  ]) {
    test(`teclado abre no foco, digita e enquadra em ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await page.waitForSelector('.field__value');
      const fields = page.locator('.field__value');

      // Espera o foco automático inicial (70 ms) para o blur/foco abaixo não
      // correr com ele: o timer podia refocar o campo entre o blur e o focus,
      // e um focus em elemento já focado não dispara o evento.
      await page.waitForFunction(() => document.activeElement?.classList.contains('field__value'));

      // O foco automático inicial não abre o teclado.
      await expect(page.locator('.keyboard')).toHaveCount(0);

      // USUÁRIO: abrir no foco e digitar direto, sem OK.
      // blur antes: focar o elemento que já tem foco não dispara focus.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await fields.nth(0).focus();
      await expect(page.locator('.keyboard')).toBeVisible();
      await expect.poll(() => focusedKey(page)).toBe(true);
      await page.waitForTimeout(150);

      for (const digit of ['2', '6', '9']) await page.keyboard.press(digit);
      await expect(fields.nth(0)).toHaveText('269');

      // SENHA: mesmo comportamento, um ● por caractere.
      await fields.nth(1).focus();
      await page.waitForTimeout(150);
      for (const digit of ['2', '6', '9']) await page.keyboard.press(digit);
      await expect.poll(() => masks(page, 1)).toBe(3);

      // RC1/RC3: o contêiner rola de verdade e o teclado cabe inteiro.
      const framing = await page.evaluate(() => {
        const scroller = document.querySelector('.onboarding')!;
        const keyboard = document.querySelector('.keyboard')!.getBoundingClientRect();
        return {
          overflowY: getComputedStyle(scroller).overflowY,
          scrollable: scroller.scrollHeight > scroller.clientHeight,
          keyboardBottom: Math.round(keyboard.bottom),
          innerHeight: window.innerHeight
        };
      });
      expect(framing.overflowY).toBe('auto');
      expect(framing.keyboardBottom).toBeLessThanOrEqual(framing.innerHeight + 1);

      // RC4: maiúsculas e símbolos inserem o que a tecla mostra.
      await fields.nth(0).focus();
      await page.locator('.key[aria-label="Maiúsculas"]').click();
      await page.locator('.key[aria-label="A"]').click();
      await page.locator('.key[aria-label="@"]').click();
      await page.locator('.key[aria-label="_"]').click();
      await page.locator('.key[aria-label="!"]').click();
      await page.locator('.key[aria-label="Maiúsculas"]').click();
      await page.locator('.key[aria-label="b"]').click();
      await expect(fields.nth(0)).toHaveText('269A@_!b');

      // Backspace do controle e ⌫ do teclado apagam.
      await page.keyboard.press('Backspace');
      await expect(fields.nth(0)).toHaveText('269A@_!');
      await page.locator('.key[aria-label="Apagar"]').click();
      await expect(fields.nth(0)).toHaveText('269A@_');

      // Setas percorrem teclas e OK insere.
      const labelBefore = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(120);
      const labelAfter = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
      expect(labelAfter).not.toBe(labelBefore);
      // OK insere na tecla focada (foca uma tecla de texto para ser determinístico).
      await page.evaluate(() => document.querySelector<HTMLElement>('.key[aria-label="1"]')?.focus());
      const beforeInsert = (await fields.nth(0).textContent()) ?? '';
      await page.keyboard.press('Enter');
      await expect
        .poll(async () => ((await fields.nth(0).textContent()) ?? '').length)
        .toBe(beforeInsert.length + 1);

      // Pronto devolve o foco ao campo e fecha o teclado.
      await page.locator('.key[aria-label="Pronto"]').click();
      await expect(page.locator('.keyboard')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-field'))).toBe('username');
      await expect(page.getByRole('heading', { name: /^LeveIPTV$/i })).toBeVisible();

      // OK segurado (repeat) não altera o campo.
      await page.waitForTimeout(550);
      await fields.nth(1).focus();
      await expect(page.locator('.keyboard')).toBeVisible();
      const maskedBefore = await masks(page, 1);
      await page.evaluate(() => {
        const target = document.activeElement ?? document.body;
        target.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true, cancelable: true, repeat: true })
        );
      });
      await expect.poll(() => masks(page, 1)).toBe(maskedBefore);

      // Voltar/Escape fecha o teclado sem sair do onboarding.
      await page.keyboard.press('Escape');
      await expect(page.locator('.keyboard')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: /^LeveIPTV$/i })).toBeVisible();

      // ENTRAR alcançável pelo D-pad a partir do campo.
      await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-field'))).toBe('password');
      // O foco de retorno é agendado em requestAnimationFrame; em máquina lenta
      // a seta podia chegar antes dele e ser devolvida ao campo.
      await page.waitForTimeout(120);
      await page.keyboard.press('ArrowDown');
      const action = await page.evaluate(() => (document.activeElement?.textContent ?? '').toLowerCase());
      if (!action.includes('entrar')) await page.keyboard.press('ArrowLeft');
      await expect
        .poll(() =>
          page.evaluate(() => (document.activeElement?.textContent ?? '').toLowerCase().includes('entrar'))
        )
        .toBe(true);
    });
  }

  test('fora do onboarding, dígitos continuam trocando de canal', async ({ page }) => {
    await page.addInitScript((payload) => {
      window.localStorage.setItem('leveiptv.state', JSON.stringify(payload));
    }, STATE);
    await page.goto('/');
    await expect(page.locator('.hero h1')).toBeVisible();

    const detail = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          window.addEventListener('leveiptv:channel', (event) => resolve(String((event as CustomEvent).detail)), {
            once: true
          });
          document.body.dispatchEvent(
            new KeyboardEvent('keydown', { key: '5', keyCode: 53, bubbles: true, cancelable: true })
          );
          setTimeout(() => resolve('none'), 500);
        })
    );
    expect(detail).toBe('5');
  });
});
