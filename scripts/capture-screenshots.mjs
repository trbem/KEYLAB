import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('docs/screenshots', { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
// 离线演示目录，避免截图里出现数据库错误提示；隐藏 Next.js 开发指示器
await page.route('**/rest/v1/**', route => route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
await page.addInitScript(() => {
  const hide = () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal{display:none!important}'; (document.head || document.documentElement).appendChild(style); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hide); else hide();
});

async function shot(name) { await page.screenshot({ path: `docs/screenshots/${name}.png` }); console.log('saved', name); }

// 1. 首页（默认合体）与拆解演示态
await page.goto('http://localhost:3000/');
await page.locator('.home-canvas canvas').waitFor({ timeout: 30000 });
await page.waitForTimeout(3500);
await shot('home');
await page.getByRole('button', { name: /观看演示/ }).click();
await page.waitForTimeout(3000);
await shot('home-exploded');

// 2. 工作台爆炸视图
await page.goto('http://localhost:3000/builder');
await page.locator('.canvas-wrap canvas').waitFor({ timeout: 30000 });
await page.waitForTimeout(3500);
await shot('builder-exploded');

// 3. 键帽工坊 + 平面编辑
await page.getByRole('button', { name: '键帽工坊' }).click();
await page.getByRole('button', { name: '平面', exact: true }).click();
await page.getByRole('button', { name: '编辑 Q', exact: true }).click();
await page.getByLabel('图例文字').fill('K');
await page.getByLabel('键帽颜色').evaluate(el => { el.value = '#9d70ff'; el.dispatchEvent(new Event('input', { bubbles: true })); });
await page.waitForTimeout(800);
await shot('keycap-studio');

// 4. 配件商城
await page.goto('http://localhost:3000/parts');
await page.locator('.library-card').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);
await shot('parts-library');

// 5. Ace 68 预览
await page.goto('http://localhost:3000/parts/ace68');
await page.locator('.ace-stage canvas').waitFor({ timeout: 30000 });
await page.getByRole('button', { name: '拆解' }).click();
await page.waitForTimeout(2500);
await shot('ace68-preview');

await browser.close();
console.log('done');