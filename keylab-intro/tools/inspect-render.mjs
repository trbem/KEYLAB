import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { startStaticServer, closeStaticServer } from './server.mjs';
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const hosted = await startStaticServer(process.cwd());
const browser = await chromium.launch({ headless: true, executablePath: fs.existsSync(chrome) ? chrome : undefined, args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  await page.goto(hosted.origin + '/keylab-intro/tools/render-media.html');
  await page.waitForFunction(() => window.mediaReady === true || Boolean(window.mediaError), { timeout: 120000 });
  const result = await page.evaluate(() => { window.renderAt('exploded', 2.2); return window.inspectScene(); });
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
  await closeStaticServer(hosted.server);
}
