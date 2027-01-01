// Gera docs/screenshots/{home,live,detail}-1920x1080.png a partir do preview local.
// Requer `npm run preview` em http://127.0.0.1:4173 e o Chromium do Playwright.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const baseURL = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
const state = {
  profiles: [{ id: 'demo', name: 'Demonstração', kind: 'm3u', demo: true, createdAt: 1 }],
  activeProfileId: 'demo',
  prefs: {},
  favorites: [],
  history: [],
  pinHash: null,
  searches: []
};

mkdirSync('docs/screenshots', { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await context.newPage();
await page.addInitScript((payload) => {
  window.localStorage.setItem('leveiptv.state', JSON.stringify(payload));
}, state);

await page.goto(baseURL, { waitUntil: 'networkidle' });
await page.locator('.hero h1').waitFor({ timeout: 20_000 });
await page.waitForTimeout(800);
await page.screenshot({ path: 'docs/screenshots/home-1920x1080.png' });
console.log('home-1920x1080.png');

await page.locator('[data-focusable="true"]', { hasText: 'TV ao Vivo' }).first().click();
await page.locator('.live__channels .channel').first().waitFor({ timeout: 20_000 });
await page.waitForTimeout(500);
await page.screenshot({ path: 'docs/screenshots/live-1920x1080.png' });
console.log('live-1920x1080.png');

await page.locator('[data-focusable="true"]', { hasText: 'Filmes' }).first().click();
await page.locator('.grid .card').first().waitFor({ timeout: 20_000 });
await page.locator('.grid .card').first().click();
await page.locator('.detail').waitFor({ timeout: 20_000 });
await page.waitForTimeout(500);
await page.screenshot({ path: 'docs/screenshots/detail-1920x1080.png' });
console.log('detail-1920x1080.png');

await browser.close();
