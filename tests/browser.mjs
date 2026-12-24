import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url).pathname;
const only = process.argv[2] ?? '';
const TYPES = { '.webm': 'audio/webm', '.wav': 'audio/wav' };
const TYPICAL_CSP = "script-src 'self' 'nonce-a' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'";
const STRICT_CSP = "default-src 'none'; media-src 'self' http://127.0.0.1:*";

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/embed') {
    response.setHeader('Content-Type', 'text/html');
    return response.end(`<title>embed</title><iframe allow="autoplay" src="http://localhost:${server.address().port}/page?media=music"></iframe>`);
  }
  if (url.pathname === '/page') {
    response.setHeader('Content-Type', 'text/html');
    response.setHeader('Content-Security-Policy', url.searchParams.get('strict') ? STRICT_CSP : TYPICAL_CSP);
    const host = url.searchParams.get('cross') ? `http://127.0.0.1:${server.address().port}` : '';
    return response.end(`<title>${url.searchParams.get('media')}</title><audio controls loop src="${host}/${url.searchParams.get('media')}.webm"></audio>`);
  }
  try {
    const body = readFileSync(join(root, 'tests/media', url.pathname));
    response.setHeader('Content-Type', TYPES[extname(url.pathname)]);
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://localhost:${server.address().port}`;

const extension = join(mkdtempSync(join(tmpdir(), 'unscore-')), 'extension');
cpSync(join(root, 'extension'), extension, { recursive: true });
const manifest = JSON.parse(readFileSync(join(extension, 'manifest.json')));
manifest.host_permissions.push('http://localhost/*');
manifest.content_scripts[0].matches.push('http://localhost/*');
manifest.permissions.push('tabCapture');
delete manifest.optional_permissions;
writeFileSync(join(extension, 'manifest.json'), JSON.stringify(manifest));

const launch = (args) =>
  chromium.launchPersistentContext('', {
    executablePath: process.env.CHROME,
    headless: false,
    args: ['--headless=new', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required',
      `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, ...args],
  });
const probe = await launch([]);
const worker = probe.serviceWorkers()[0] ?? (await probe.waitForEvent('serviceworker'));
const id = new URL(worker.url()).host;
await probe.close();
const browser = await launch([`--allowlisted-extension-id=${id}`]);
const background = browser.serviceWorkers()[0] ?? (await browser.waitForEvent('serviceworker'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const settings = (values) => background.evaluate((v) => chrome.storage.local.set(v), values);
const tabId = (page) => page.title().then((title) => background.evaluate(async (t) => (await chrome.tabs.query({})).find((x) => x.title === t).id, title));

async function play(media, query = '') {
  const page = await browser.newPage();
  await page.goto(`${base}/page?media=${media}${query}`);
  await page.evaluate(() => document.querySelector('audio').play());
  return page;
}

async function openPopup(page) {
  const target = await tabId(page);
  const popup = await browser.newPage();
  popup.on('pageerror', (error) => console.log('popup error', error.message));
  await popup.goto(`chrome-extension://${id}/popup.html?tab=${target}`);
  return popup;
}

const levels = async (popup, ms = 4000) => {
  const samples = [];
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    samples.push(await popup.evaluate(() => [Number(document.querySelector('#voice').value), state]));
  }
  return { voice: samples.reduce((sum, [v]) => sum + v, 0) / samples.length, state: samples.at(-1)[1] };
};
const stats = async (popup, ms = 4000) => {
  await popup.waitForFunction(() => port && state === 'cleaning', null, { timeout: 8000 });
  return popup.evaluate((duration) => new Promise((resolve) => {
  const seen = [];
  const listen = ({ stats: s }) => s && seen.push(s);
  port.onMessage.addListener(listen);
  setTimeout(() => {
    port.onMessage.removeListener(listen);
    const mean = (key) => Math.sqrt(seen.reduce((sum, s) => sum + s[key] ** 2, 0) / seen.length);
    resolve({ keptDb: 20 * Math.log10(mean('voice') / mean('input')), load: mean('load'), input: mean('input'), state });
  }, duration);
  }), ms);
};

const cases = {
  async 'music disappears, voice stays'() {
    const music = await play('music');
    const musicPopup = await openPopup(music);
    await sleep(1500);
    const removed = await stats(musicPopup, 10100);
    const voice = await play('voice');
    const kept = await stats(await openPopup(voice), 6000);
    console.log({ removed, kept });
    assert.equal(removed.state, 'cleaning');
    assert.ok(removed.keptDb < -9);
    assert.ok(kept.keptDb > -2);
    assert.ok(removed.load < 0.5);
  },

  async 'keeps cleaning in background tabs, several at once, and lists them'() {
    const pages = [await play('music'), await play('mix')];
    const front = await browser.newPage();
    await front.goto(`${base}/page?media=voice`);
    await front.bringToFront();
    assert.equal(await pages[0].evaluate(() => document.visibilityState), 'visible');
    await sleep(6000);
    const active = await background.evaluate(async () => (await chrome.tabs.query({ active: true })).map((t) => t.title));
    const { tabs } = await background.evaluate(() => chrome.storage.session.get('tabs'));
    const cleaning = Object.values(tabs).filter((t) => t.state === 'cleaning').map((t) => t.title);
    const popup = await openPopup(front);
    const listed = await popup.locator('#other-list button').allTextContents();
    const result = await stats(await openPopup(pages[0]), 10100);
    console.log({ active, cleaning, listed, result });
    assert.deepEqual(active, ['voice']);
    assert.deepEqual(listed.sort(), ['mix', 'music']);
    assert.ok(result.keptDb < -9);
  },

  async 'power button, strength and preview'() {
    const page = await play('music');
    const popup = await openPopup(page);
    await sleep(1500);
    await popup.click('#power');
    await sleep(700);
    assert.equal((await levels(popup, 400)).state, 'off');
    assert.equal(await background.evaluate((t) => chrome.action.getBadgeText({ tabId: t }), await tabId(page)), '');
    await popup.click('#power');
    await sleep(1500);
    assert.equal((await levels(popup, 400)).state, 'cleaning');
    await settings({ strength: 0 });
    await sleep(700);
    const original = await stats(popup, 2000);
    await settings({ strength: 1 });
    await popup.evaluate(() => document.querySelector('#preview').dispatchEvent(new PointerEvent('pointerdown')));
    await sleep(500);
    const previewed = await stats(popup, 2000);
    await popup.evaluate(() => document.querySelector('#preview').dispatchEvent(new PointerEvent('pointerup')));
    await sleep(500);
    const cleaned = await stats(popup, 10100);
    console.log({ original, previewed, cleaned });
    assert.ok(Math.abs(original.keptDb) < 1.5 && Math.abs(previewed.keptDb) < 1.5 && cleaned.keptDb < -9);
  },

  async 'disabled while paused never leaves a silent player'() {
    const page = await play('music');
    await sleep(1500);
    await page.evaluate(() => document.querySelector('audio').pause());
    await sleep(2500);
    const popup = await openPopup(page);
    await popup.click('#power');
    await sleep(300);
    const before = await page.evaluate(() => document.querySelector('audio').currentTime);
    await page.evaluate(() => document.querySelector('audio').play());
    await sleep(1500);
    const after = await page.evaluate(() => document.querySelector('audio').currentTime);
    assert.ok(after - before > 1, `advanced ${after - before}`);
    assert.equal((await levels(popup, 400)).state, 'off');
    await popup.click('#power');
  },

  async 'a page that blocks WebAssembly keeps its original sound'() {
    const page = await play('music', '&strict=1');
    const popup = await openPopup(page);
    await sleep(800);
    assert.equal((await levels(popup, 400)).state, 'blocked');
    assert.equal(await background.evaluate((t) => chrome.tabs.get(t).then((x) => x.audible), await tabId(page)), true);
  },

  async 'an embedded player is switched off with the page around it'() {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/embed`);
    await page.frames()[1].evaluate(() => document.querySelector('audio').play());
    await sleep(2000);
    const states = () => background.evaluate(async () => Object.values((await chrome.storage.session.get('tabs')).tabs).filter((t) => t.title === 'embed').map((t) => t.state));
    assert.deepEqual(await states(), ['cleaning']);
    await settings({ off: ['127.0.0.1'] });
    await sleep(700);
    assert.deepEqual(await states(), ['off']);
  },

  async 'cross-origin audio falls back to tab capture and survives a tab switch'() {
    const page = await play('music', '&cross=1');
    const popup = await openPopup(page);
    await sleep(800);
    assert.equal((await levels(popup, 400)).state, 'blocked');
    await popup.click('#power');
    await sleep(3500);
    const front = await browser.newPage();
    await front.bringToFront();
    const result = await stats(popup, 10100);
    console.log(result);
    assert.equal(result.state, 'cleaning');
    assert.ok(result.input > 0.01 && result.keptDb < -9);
    await popup.click('#power');
    await sleep(800);
    assert.equal(await background.evaluate(() => chrome.offscreen.hasDocument()), false);
  },

  async 'file cleaner saves a music-free WAV aligned with the source'() {
    const page = await browser.newPage();
    page.on('pageerror', (error) => console.log('cleaner error', error.message));
    await page.goto(`chrome-extension://${id}/cleaner.html`);
    const once = readFileSync(join(root, 'tests/media/mix.wav'));
    const samples = Buffer.concat(Array(5).fill(once.subarray(44)));
    const header = Buffer.from(once.subarray(0, 44));
    header.writeUInt32LE(36 + samples.length, 4);
    header.writeUInt32LE(samples.length, 40);
    await page.setInputFiles('#pick', { name: 'mix.wav', mimeType: 'audio/wav', buffer: Buffer.concat([header, samples]) });
    const started = Date.now();
    const download = page.waitForEvent('download', { timeout: 100000 });
    await page.click('#save');
    const saved = await (await download).path();
    const pcm = (buffer) => new Int16Array(new Uint8Array(buffer.subarray(44)).buffer);
    const clean = pcm(readFileSync(saved));
    const reference = pcm(readFileSync(join(root, 'tests/media/voice.wav')));
    const mixed = pcm(readFileSync(join(root, 'tests/media/mix.wav')));
    const score = (stereo) => {
      let cross = 0, power = 0, total = 0;
      for (let i = 0; i < reference.length; i++) {
        cross += stereo[2 * i] * reference[i];
        power += reference[i] ** 2;
        total += stereo[2 * i] ** 2;
      }
      const voice = cross ** 2 / power;
      return 10 * Math.log10(voice / (total - voice));
    };
    console.log({ seconds: (Date.now() - started) / 1000, frames: clean.length / 2, before: score(mixed), after: score(clean) });
    assert.equal(clean.length, samples.length / 2);
    assert.ok(score(clean) > score(mixed) + 3);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(cases)) {
  if (!new RegExp(only).test(name)) continue;
  await settings({ strength: 1, quality: 'auto', off: [] });
  try {
    await run();
    console.log('ok   ', name);
  } catch (error) {
    failed++;
    console.log('FAIL ', name, '\n', error.message.slice(0, 600));
  }
  for (const page of browser.pages().slice(1)) await page.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
