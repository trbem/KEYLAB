import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 });
await page.goto('file:///' + process.cwd().replace(/\\/g, '/') + '/docs/assets/banner.html');
await page.waitForTimeout(600);
await page.screenshot({ path: 'docs/assets/banner.png' });
await browser.close();
console.log('banner saved');