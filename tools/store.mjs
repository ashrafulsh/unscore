import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url).pathname;
const extension = `${root}extension`;
const work = mkdtempSync(`${tmpdir()}/unscore-`);
const browser = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME,
  headless: false,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  args: ['--headless=new', '--lang=en', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required',
    `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));
const base = `chrome-extension://${new URL(worker.url()).host}`;
const watch = async (id, start) => {
  const page = await browser.newPage();
  await page.goto(`https://www.youtube.com/watch?v=${id}&t=${start}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.unscore-button', { state: 'attached' });
  await page.waitForFunction((t) => document.querySelector('video').currentTime > t + 2, start, { timeout: 25000 });
  return page;
};
const moon = await watch('nr5Pj6GQL2o', 34);
const moonTab = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://*.youtube.com/*' }))[0].id);
await moon.addStyleTag({ content: '.ytp-tooltip, .ytp-ce-element, .iv-branding { visibility: hidden !important }' });
const player = moon.locator('#movie_player');
await moon.mouse.move(400, 300);
await moon.waitForTimeout(300);
await moon.mouse.move(430, 310);
await moon.waitForTimeout(500);
await player.screenshot({ path: `${root}store/source-player.jpg`, type: 'jpeg', quality: 90 });
await moon.addStyleTag({ content: '.html5-video-player > :not(.html5-video-container) { visibility: hidden !important }' });
await player.screenshot({ path: `${work}/frame.png` });

const popup = await browser.newPage();
const busy = () => document.querySelector('#voice').value > 0.55 && document.querySelector('#removed').value > 0.5;
const shoot = async (file, height) => {
  await popup.setViewportSize({ width: 336, height });
  await popup.evaluate(() => document.activeElement.blur());
  await popup.waitForTimeout(1500);
  await popup.waitForFunction(busy, null, { timeout: 20000, polling: 50 });
  await popup.screenshot({ path: `${root}store/${file}` });
};
await popup.goto(`${base}/popup.html?tab=${moonTab}`);
await shoot('source-popup.png', 424);
await popup.locator('#strength').fill('70');
await shoot('source-strength.png', 424);
await popup.locator('#strength').fill('100');
await watch('aqz-KE-bpKQ', 30);
await popup.reload();
await popup.locator('#other-list button').first().waitFor();
await shoot('source-tabs.png', 500);

execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', `${work}/frame.png`, '-i', `${root}tests/media/mix.wav`,
  '-shortest', '-vf', 'scale=960:-2,format=yuv420p', '-r', '5', '-c:v', 'libvpx', '-b:v', '2M', '-c:a', 'libopus', `${work}/moon-lesson.webm`]);
const cleaner = await browser.newPage();
await cleaner.setViewportSize({ width: 760, height: 1060 });
await cleaner.goto(`${base}/cleaner.html`);
await cleaner.setInputFiles('#pick', `${work}/moon-lesson.webm`);
await cleaner.waitForTimeout(1500);
await cleaner.screenshot({ path: `${root}store/source-file.png` });
await browser.close();
