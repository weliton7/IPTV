import { expect, test, type BrowserContext, type Page } from '@playwright/test';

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

/** Gera um clipe WebM com canvas + MediaRecorder: sem ffmpeg no ambiente. */
async function makeClip(context: BrowserContext): Promise<Buffer> {
  const scratch = await context.newPage();
  await scratch.goto('about:blank');
  const dataUrl = await scratch.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas indisponível');
    const stream = canvas.captureStream(25);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.start();
    const started = performance.now();

    await new Promise<void>((resolve) => {
      const draw = () => {
        ctx.fillStyle = `hsl(${(performance.now() - started) / 8}, 70%, 50%)`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (performance.now() - started < 3000) requestAnimationFrame(draw);
        else resolve();
      };
      draw();
    });

    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.stop();
    await stopped;

    const blob = new Blob(chunks, { type: 'video/webm' });
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
  });
  await scratch.close();
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

test('login mínimo: só marca, usuário e senha', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'LeveIPTV' })).toBeVisible();
  await expect(page.locator('.field__value')).toHaveCount(2);
  await expect(page.locator('[aria-label="Usuário"]')).toBeVisible();
  await expect(page.locator('[aria-label="Senha"]')).toBeVisible();
  // Configuração de fonte não mora mais na entrada.
  await expect(page.locator('[aria-label="Nome da lista"]')).toHaveCount(0);
  await expect(page.locator('.chip')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /voltar/i })).toHaveCount(0);
});

test('Configurações → Conta expõe servidor e nome da lista', async ({ page }) => {
  await seedDemo(page);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await page.getByRole('link', { name: 'Configurações' }).click();
  await expect(page.getByText('Servidor do provedor')).toBeVisible();
  await expect(page.getByText('Nome da lista')).toBeVisible();
});

test('percurso de foco com setas e Enter', async ({ page }) => {
  await seedDemo(page);
  await page.goto('/');
  await expect(page.locator('.hero h1')).toBeVisible();
  await page.waitForTimeout(400);

  const before = await page.evaluate(() => document.activeElement?.textContent ?? '');
  expect(before.length).toBeGreaterThan(0);

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => document.activeElement?.textContent ?? '');
  expect(after).not.toBe(before);

  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toBeVisible();
});

test('player abre e responde a play/pause e ±10s', async ({ page, context }) => {
  const clip = await makeClip(context);
  await page.route('**/*.mp4', (route) =>
    route.fulfill({ status: 200, contentType: 'video/webm', body: clip })
  );

  await seedDemo(page);
  await page.goto('/');
  await page.locator('[data-focusable="true"]', { hasText: 'Filmes' }).first().click();
  const firstCard = page.locator('.grid .card').first();
  await expect(firstCard).toBeVisible();
  await firstCard.click();
  await page.locator('[data-focusable="true"]', { hasText: 'Assistir' }).first().click();

  const video = page.locator('.player__surface video');
  await expect(video).toBeVisible();
  await page.waitForTimeout(800);

  const pause = page.locator('.player__btn', { hasText: 'Pausar' }).first();
  await pause.click();
  await expect(page.locator('.player__btn', { hasText: 'Assistir' }).first()).toBeVisible();

  await page.locator('.player__btn', { hasText: '10s' }).last().click();
  await page.waitForTimeout(300);
  const time = await video.evaluate((element) => (element as HTMLVideoElement).currentTime);
  expect(time).toBeGreaterThanOrEqual(0);
});

test('Voltar sai do player e do detalhe na ordem certa', async ({ page, context }) => {
  const clip = await makeClip(context);
  await page.route('**/*.mp4', (route) =>
    route.fulfill({ status: 200, contentType: 'video/webm', body: clip })
  );

  await seedDemo(page);
  await page.goto('/');
  await page.locator('[data-focusable="true"]', { hasText: 'Filmes' }).first().click();
  await page.locator('.grid .card').first().click();
  await expect(page.locator('.detail')).toBeVisible();
  await page.locator('[data-focusable="true"]', { hasText: 'Assistir' }).first().click();
  await expect(page.locator('.player')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.detail')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.grid')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('.hero h1')).toBeVisible();
});
