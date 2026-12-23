import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.env.KEYLAB_URL ?? 'http://localhost:3000';
mkdirSync('docs/screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error)));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.route('**/rest/v1/**', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
await page.addInitScript(() => {
  const hide = () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal{display:none!important}'; (document.head || document.documentElement).appendChild(style); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hide); else hide();
});
const shot = async (name) => { await page.screenshot({ path: `docs/screenshots/${name}.png` }); console.log('saved', name); };

await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
await page.locator('.home-canvas canvas').waitFor({ timeout: 60000 });
await page.waitForTimeout(5000);
await shot('home-ev63');
await page.getByRole('button', { name: /观看演示/ }).click();
await page.waitForTimeout(4500);
await shot('home-ev63-exploded');

await page.goto(`${base}/parts/ev63`, { waitUntil: 'domcontentloaded' });
await page.locator('.ev63-canvas canvas').waitFor({ timeout: 60000 });
await page.waitForTimeout(5000);
await shot('ev63-preview');
await page.getByRole('button', { name: '拆解' }).click();
await page.waitForTimeout(4500);
await shot('ev63-preview-exploded');

// 桌面端：验证产品页点选键帽与无 WebGL 降级提示
await page.locator('.ev63-canvas canvas').click({ position: { x: 640, y: 300 } });
await page.waitForTimeout(600);
console.log('selected text:', await page.locator('.ev63-footer span').nth(1).innerText());
await page.getByRole('button', { name: '重置视角' }).click();
await page.waitForTimeout(1500);

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
await page.locator('.home-canvas canvas').waitFor({ timeout: 60000 });
await page.waitForTimeout(4500);
await page.screenshot({ path: 'docs/screenshots/home-ev63-mobile.png', fullPage: true });
console.log('saved home-ev63-mobile');
await page.goto(`${base}/parts/ev63`, { waitUntil: 'domcontentloaded' });
await page.locator('.ev63-canvas canvas').waitFor({ timeout: 60000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: 'docs/screenshots/ev63-preview-mobile.png', fullPage: true });
console.log('saved ev63-preview-mobile');

await browser.close();
console.log(errors.length ? `console errors: ${errors.join(' | ')}` : 'no console errors');
console.log('done');