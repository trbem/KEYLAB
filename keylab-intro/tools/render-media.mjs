import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startStaticServer, closeStaticServer } from './server.mjs';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const workspace = path.resolve(toolsDir, '../..');
const assets = path.resolve(toolsDir, '../src/assets');
fs.mkdirSync(assets, { recursive: true });
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const clips = [
  { name: 'wide', file: 'hero-wide.webm', poster: 'hero-wide.webp', posterTime: 0.7 },
  { name: 'exploded', file: 'hero-exploded.webm', poster: 'hero-exploded.webp', posterTime: 2.2 },
  { name: 'detail', file: 'hero-detail.webm', poster: 'hero-detail.webp', posterTime: 1.4 },
];
let server;
let browser;
try {
  const hosted = await startStaticServer(workspace);
  server = hosted.server;
  browser = await chromium.launch({
    headless: true,
    executablePath: fs.existsSync(chrome) ? chrome : undefined,
    args: ['--enable-unsafe-swiftshader', '--hide-scrollbars'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('Renderer page error:', error.message));
  await page.goto(hosted.origin + '/keylab-intro/tools/render-media.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.mediaReady === true || Boolean(window.mediaError), { timeout: 120000 });
  const mediaError = await page.evaluate(() => window.mediaError || '');
  if (mediaError) throw new Error(mediaError);
  const supported = await page.evaluate(() => window.mediaRecorderSupported);
  if (!supported) throw new Error('MEDIARECORDER_UNAVAILABLE');
  for (const clip of clips) {
    const poster = await page.evaluate(({ name, time }) => window.getPoster(name, time), { name: clip.name, time: clip.posterTime });
    const posterBuffer = Buffer.from(poster, 'base64');
    fs.writeFileSync(path.join(assets, clip.poster), posterBuffer);
    if (clip.name === 'exploded') fs.writeFileSync(path.join(assets, 'structure.webp'), posterBuffer);
    if (clip.name === 'detail') fs.writeFileSync(path.join(assets, 'detail.webp'), posterBuffer);
    console.log('Poster:', clip.poster, posterBuffer.byteLength, 'bytes');
    const video = await page.evaluate(({ name }) => window.captureClip(name, 6), { name: clip.name }, { timeout: 120000 });
    const buffer = Buffer.from(video.base64, 'base64');
    if (!buffer.length || buffer.length > 5.5 * 1024 * 1024) throw new Error('Unexpected video size for ' + clip.file + ': ' + buffer.length);
    fs.writeFileSync(path.join(assets, clip.file), buffer);
    console.log('Video:', clip.file, buffer.length, 'bytes', video.mimeType);
  }
  console.log('KEYLAB media generation completed:', assets);
} catch (error) {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) await closeStaticServer(server);
}
