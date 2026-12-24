import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import * as playwright from 'playwright-core';

const docs = new URL('../docs/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const files = readdirSync(docs, { recursive: true }).filter((name) => name.endsWith('.html'));
for (const file of files) {
  const page = readFileSync(join(docs, file), 'utf8');
  const at = new URL(file, 'http://x/unscore/');
  for (const [, link] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = new URL(link.replace('https://ashrafulsh.github.io', 'http://x'), at);
    if (url.host !== 'x') continue;
    const target = join(docs, url.pathname.replace('/unscore/', ''), url.pathname.endsWith('/') ? 'index.html' : '');
    assert.ok(existsSync(target), `${file}: ${link}`);
    if (url.hash) assert.ok(readFileSync(target, 'utf8').includes(`id="${url.hash.slice(1)}"`), `${file}: ${link}`);
  }
  for (const [, data] of page.matchAll(/<script type="application\/(?:ld\+)?json"[^>]*>(.*?)<\/script>/gs)) JSON.parse(data);
  assert.equal(page.match(/<h1/g).length, 1, file);
}
console.log('ok    links, anchors, JSON and headings of', files.length, 'pages');

const server = createServer((request, response) => {
  let path = join(docs, new URL(request.url, 'http://x').pathname.replace('/unscore/', ''));
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (!existsSync(path)) return response.writeHead(404).end();
  const body = readFileSync(path);
  const [, from] = /bytes=(\d+)-/.exec(request.headers.range ?? '') ?? [];
  response.writeHead(from ? 206 : 200, {
    'Content-Type': TYPES[extname(path)] ?? 'text/plain', 'Accept-Ranges': 'bytes',
    ...(from && { 'Content-Range': `bytes ${from}-${body.length - 1}/${body.length}` }),
  });
  response.end(body.subarray(Number(from ?? 0)));
}).listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://localhost:${server.address().port}/unscore/`;

for (const [name, options] of [
  ['chromium', { executablePath: process.env.CHROME, args: ['--headless=new', '--disable-audio-output', '--autoplay-policy=no-user-gesture-required'] }],
  ['firefox', { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.cubeb.backend': 'null' } }],
]) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const browser = await playwright[name].launch({ ...options, executablePath: options.executablePath ?? process.env.FIREFOX });
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.log(name, error.message));
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target instanceof AudioDestinationNode) {
        window.meter = new AnalyserNode(this.context, { fftSize: 32768 });
        connect.call(this, window.meter);
      }
      return connect.call(this, target, ...rest);
    };
    window.loudness = () => {
      const data = new Float32Array(32768);
      window.meter.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
    };
  });
  const introLevel = async (strength) => {
    await page.fill('#demo-strength', String(strength));
    await page.evaluate(() => (document.querySelector('audio').currentTime = 0.1));
    await page.waitForTimeout(1000);
    return page.evaluate(() => window.loudness());
  };
  await page.goto(base);
  await page.click('#demo-play');
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.5, null, { timeout: 15000 });
  const [original, cleaned] = [await introLevel(0), await introLevel(100)];
  console.log(name, 'demo intro', { original, cleaned, status: await page.textContent('#demo-status') });
  assert.ok(original > 0.01 && cleaned < original / 3);

  await page.goto(`${base}ar/`);
  await page.setInputFiles('#pick', new URL('media/mix.wav', import.meta.url).pathname);
  const download = page.waitForEvent('download', { timeout: 60000 });
  await page.click('#save');
  assert.equal(statSync(await (await download).path()).size, statSync(new URL('media/mix.wav', import.meta.url).pathname).size);
  console.log('ok   ', name, 'demo and online cleaner:', await page.textContent('#message'));
  await browser.close();
}
server.close();
