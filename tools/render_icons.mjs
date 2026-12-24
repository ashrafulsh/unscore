import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage();
for (const [size, source] of [[128, 'extension/icons/logo.svg'], [48, 'extension/icons/logo.svg'], [32, 'tools/icon-small.svg'], [16, 'tools/icon-small.svg']]) {
  await page.setViewportSize({ width: size, height: size });
  const svg = readFileSync(new URL(source, root), 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
  await page.setContent(`<body style="margin:0">${svg}`);
  await page.screenshot({ path: new URL(`extension/icons/${size}.png`, root).pathname, omitBackground: true });
}
await browser.close();
