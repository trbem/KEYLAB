import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startStaticServer, closeStaticServer } from './server.mjs';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(toolsDir, '..');
const requested = process.argv.find((arg) => arg.startsWith('--root=')) || '--root=src';
const rootName = requested.slice('--root='.length);
assert.ok(rootName === 'src' || rootName === 'dist', 'root must be src or dist');
const root = path.resolve(siteDir, rootName);
const artifacts = path.join(siteDir, 'artifacts');
fs.mkdirSync(artifacts, { recursive: true });

function verifyStaticFiles() {
  const index = path.join(root, 'index.html');
  const stat = fs.lstatSync(index);
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'index.html must be a regular file');
  const html = fs.readFileSync(index, 'utf8');
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert.ok(!/localhost|127\.0\.0\.1/.test(html), 'public HTML must not contain localhost links');
  assert.ok(!/href=["']#["']/.test(html), 'empty links are not allowed');
  assert.ok(!/localStorage|indexedDB|fetch\s*\(/.test(js), 'site must not use storage or remote data');
  const refs = [];
  for (const match of html.matchAll(/(?:src|href|poster)="([^"]+)"/g)) refs.push(match[1]);
  for (const match of css.matchAll(/url\(["']?([^)"']+)["']?\)/g)) refs.push(match[1]);
  const localRefs = refs.filter((ref) => ref.startsWith('./'));
  assert.ok(localRefs.length >= 10, 'expected local CSS, JS and media references');
  for (const ref of localRefs) {
    const file = path.resolve(root, ref);
    assert.ok(file === root || file.startsWith(root + path.sep), 'asset escapes root: ' + ref);
    assert.ok(fs.existsSync(file) && fs.statSync(file).isFile(), 'missing local asset: ' + ref);
  }
  const external = refs.filter((ref) => /^https?:/.test(ref));
  assert.ok(external.every((ref) => ref === 'https://github.com/trbem/KEYLAB'), 'unexpected external URL');
  for (const name of ['hero-wide', 'hero-exploded', 'hero-detail']) {
    const video = fs.readFileSync(path.join(root, 'assets', name + '.webm'));
    const poster = fs.readFileSync(path.join(root, 'assets', name + '.webp'));
    assert.ok(video.readUInt32BE(0) === 0x1a45dfa3, name + ' is not WebM');
    assert.ok(video.length > 100000 && video.length <= 5.5 * 1024 * 1024, name + ' video size outside budget');
    assert.ok(poster.subarray(0, 4).toString() === 'RIFF' && poster.subarray(8, 12).toString() === 'WEBP', name + ' is not WebP');
    assert.ok(poster.length <= 250 * 1024, name + ' poster outside budget');
  }
  return { localReferences: localRefs.length, htmlBytes: Buffer.byteLength(html), cssBytes: Buffer.byteLength(css), jsBytes: Buffer.byteLength(js) };
}

const staticResult = verifyStaticFiles();
const hosted = await startStaticServer(root);
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: fs.existsSync(chrome) ? chrome : undefined,
  args: ['--enable-unsafe-swiftshader', '--hide-scrollbars'],
});
const checks = [];
const errors = [];

async function waitForVideo(page, index) {
  await page.waitForFunction((target) => {
    const video = document.querySelectorAll('[data-slide] video')[target];
    return video && video.readyState >= 2 && !video.paused && video.currentTime > 0.02;
  }, index, { polling: 100, timeout: 20000 });
}

async function releaseCarousel(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(80);
}

async function selectSlide(page, index, verifyPlayback = true) {
  await page.locator('[data-slide-to="' + index + '"]').click();
  const state = await page.evaluate((target) => {
    const slides = Array.from(document.querySelectorAll('[data-slide]'));
    const track = document.querySelector('.carousel-track');
    return { active: slides[target].classList.contains('is-active'), hidden: slides[target].getAttribute('aria-hidden'), transform: track.style.transform };
  }, index);
  assert.equal(state.active, true);
  assert.equal(state.hidden, 'false');
  const expectedTransform = index === 0 ? '0%' : '-' + index * 100 + '%';
  assert.ok(state.transform.includes(expectedTransform));
  if (verifyPlayback) {
    await releaseCarousel(page);
    try {
      await waitForVideo(page, index);
    } catch (error) {
      console.error('Video playback state', await page.evaluate((target) => {
        const video = document.querySelectorAll('[data-slide] video')[target];
        return { ready: video.readyState, paused: video.paused, time: video.currentTime, error: video.error && { code: video.error.code, message: video.error.message }, network: video.networkState, src: video.currentSrc, hidden: document.hidden };
      }, index));
      throw error;
    }
  }
}

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push('pageerror: ' + error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push('HTTP ' + response.status() + ': ' + response.url());
  });
  await page.goto(hosted.origin, { waitUntil: 'networkidle' });
  await page.mouse.move(0, 0);
  assert.equal(await page.locator('[data-slide]').count(), 3);
  assert.equal(await page.locator('[data-current-slide]').textContent(), '01');
  await waitForVideo(page, 0);
  checks.push('首支 WebM 实际播放');

  await page.locator('[data-autoplay]').click();
  assert.equal(await page.locator('[data-autoplay]').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('[data-autoplay-label]').textContent(), /继续/);
  await page.locator('[data-autoplay]').click();
  assert.equal(await page.locator('[data-autoplay]').getAttribute('aria-pressed'), 'false');
  checks.push('暂停与继续自动轮播');

  await selectSlide(page, 1);
  assert.equal(await page.locator('[data-current-slide]').textContent(), '02');
  await selectSlide(page, 2);
  assert.equal(await page.locator('[data-current-slide]').textContent(), '03');
  checks.push('分页切换、水平轨道与三支视频播放');

  await page.locator('[data-slide-to="2"]').focus();
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.querySelectorAll('[data-slide]')[1].classList.contains('is-active'));
  await page.locator('[data-next]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-slide]')[2].classList.contains('is-active'));
  await page.locator('[data-previous]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-slide]')[1].classList.contains('is-active'));
  assert.match(await page.locator('[data-autoplay-label]').textContent(), /继续/);
  checks.push('方向键、上一张/下一张与手动停止自动推进');

  await releaseCarousel(page);
  await page.dispatchEvent('.carousel-viewport', 'pointerdown', { pointerId: 7, pointerType: 'touch', clientX: 1200, clientY: 300, button: 0 });
  await page.dispatchEvent('.carousel-viewport', 'pointerup', { pointerId: 7, pointerType: 'touch', clientX: 900, clientY: 305, button: 0 });
  await page.waitForFunction(() => document.querySelectorAll('[data-slide]')[2].classList.contains('is-active'));
  checks.push('Pointer 横向滑动');

  await page.locator('.primary-nav a[href="#features"]').click();
  await page.waitForFunction(() => location.hash === '#features');
  const externalLinks = await page.locator('a[href="https://github.com/trbem/KEYLAB"]').evaluateAll((links) => links.map((link) => ({ target: link.target, rel: link.rel })));
  assert.ok(externalLinks.length >= 2 && externalLinks.every((link) => link.target === '_blank' && link.rel.includes('noopener') && link.rel.includes('noreferrer')));
  checks.push('锚点导航与 GitHub 外链属性');

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await selectSlide(page, 0, false);
  await releaseCarousel(page);
  await page.waitForTimeout(750);
  await page.screenshot({ path: path.join(artifacts, 'desktop-1440.png') });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  checks.push('1440px 布局与截图');

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  await page.screenshot({ path: path.join(artifacts, 'desktop-1920.png') });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  await page.screenshot({ path: path.join(artifacts, 'tablet-768.png') });
  checks.push('1920px 与 768px 无横向溢出');
  await context.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  await mobile.goto(hosted.origin, { waitUntil: 'networkidle' });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  assert.equal(await mobile.locator('[data-next]').isVisible(), true);
  await mobile.screenshot({ path: path.join(artifacts, 'mobile-390.png') });
  await mobile.locator('[data-next]').click();
  await mobile.waitForFunction(() => document.querySelectorAll('[data-slide]')[1].classList.contains('is-active'));
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
  checks.push('390px 移动布局与轮播控制');
  await mobile.close();

  const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await reduced.goto(hosted.origin, { waitUntil: 'networkidle' });
  assert.equal(await reduced.locator('[data-autoplay]').isDisabled(), true);
  assert.equal(await reduced.locator('[data-slide] video').evaluateAll((videos) => videos.every((video) => video.paused)), true);
  assert.equal(await reduced.locator('.reveal').first().evaluate((element) => getComputedStyle(element).opacity), '1');
  assert.equal(await reduced.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
  checks.push('减少动态效果：无自动播放、无平滑滚动、正文可见');
  await reduced.close();

  const failure = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await failure.route('**/assets/hero-wide.webm', (route) => route.abort());
  await failure.goto(hosted.origin, { waitUntil: 'networkidle' });
  await failure.locator('[data-media-status]').first().waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(await failure.locator('[data-slide] video').first().getAttribute('poster'), './assets/hero-wide.webp');
  await failure.locator('[data-next]').click();
  await failure.waitForFunction(() => document.querySelectorAll('[data-slide]')[1].classList.contains('is-active'));
  checks.push('视频失败保留 poster、显示说明且导航可用');
  await failure.close();

  const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const noJs = await noJsContext.newPage();
  await noJs.goto(hosted.origin, { waitUntil: 'networkidle' });
  assert.equal(await noJs.locator('.carousel-controls').isVisible(), false);
  assert.equal(await noJs.locator('.carousel-slide').first().isVisible(), true);
  assert.equal(await noJs.locator('#features').isVisible(), true);
  checks.push('无 JavaScript 时 poster 与正文可读');
  await noJsContext.close();

  assert.deepEqual(errors, [], 'browser console/network errors');
  checks.push('无未处理控制台错误、Promise rejection 或资源 404');
  console.log(JSON.stringify({ root: rootName, origin: hosted.origin, static: staticResult, checks, screenshots: ['desktop-1440.png', 'desktop-1920.png', 'tablet-768.png', 'mobile-390.png'] }, null, 2));
} catch (error) {
  console.error('Captured browser errors:', JSON.stringify(errors));
  throw error;
} finally {
  await browser.close();
  await closeStaticServer(hosted.server);
}
