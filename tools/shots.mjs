import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url).pathname;
const extension = `${root}extension`;
const lang = process.argv[2] ?? 'en';
const browser = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME,
  headless: false,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  env: { ...process.env, LANGUAGE: lang, LC_ALL: '' },
  args: ['--headless=new', `--lang=${lang}`, '--disable-audio-output', '--autoplay-policy=no-user-gesture-required',
    `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
const page = await browser.newPage();
await page.goto('https://www.youtube.com/watch?v=jNQXAC9IVRw', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.unscore-button', { state: 'attached' });
await page.waitForTimeout(3000);
if (lang === 'en') {
  await page.addStyleTag({
    content: 'video, .ytp-watermark, .annotation, .iv-branding, .ytp-ce-element, .ytp-tooltip { visibility: hidden !important } .html5-video-player { background: #1b2140 !important }',
  });
  await page.mouse.move(400, 400);
  await page.waitForTimeout(300);
  await page.mouse.move(420, 420);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${root}site/assets/player.png`, clip: { x: 16, y: 603, width: 873, height: 120 } });
}
const id = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://*.youtube.com/*' }))[0].id);
const popup = await browser.newPage();
await popup.setViewportSize({ width: 336, height: 424 });
await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html?tab=${id}`);
const busy = () => document.querySelector('#voice').value > 0.6 && document.querySelector('#removed').value > 0.4;
await popup.waitForTimeout(1500);
await popup.waitForFunction(busy, null, { timeout: 25000, polling: 50 }).catch(() => console.log('no busy moment', lang));
await popup.screenshot({ path: `${root}site/assets/popup${lang === 'en' ? '' : `-${lang}`}.png` });
if (lang === 'en') {
  const second = await browser.newPage();
  await second.goto('https://www.youtube.com/watch?v=aqz-KE-bpKQ', { waitUntil: 'domcontentloaded' });
  await second.waitForTimeout(6000);
  await popup.setViewportSize({ width: 336, height: 500 });
  await popup.reload();
  await popup.locator('#other-list button').first().waitFor({ timeout: 10000 });
  await popup.waitForTimeout(1500);
  await popup.screenshot({ path: `${root}store/source-tabs.png` });
  const cleaner = await browser.newPage();
  await cleaner.setViewportSize({ width: 760, height: 830 });
  await cleaner.goto(`chrome-extension://${new URL(worker.url()).host}/cleaner.html`);
  await cleaner.setInputFiles('#pick', { name: 'interview.wav', mimeType: 'audio/wav', buffer: readFileSync(`${root}tests/media/mix.wav`) });
  await cleaner.waitForTimeout(800);
  await cleaner.screenshot({ path: `${root}store/source-file.png` });
}
await browser.close();
