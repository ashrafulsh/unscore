import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url).pathname;
const paper = readFileSync(`${root}docs/index.html`, 'utf8').match(/<div class="paper"[\s\S]*?<\/svg><svg[\s\S]*?<\/svg>/)[0];
const image = (path) => `data:image/${path.endsWith('jpg') ? 'jpeg' : 'png'};base64,${readFileSync(root + path).toString('base64')}`;
const logo = `data:image/svg+xml;base64,${readFileSync(`${root}extension/icons/logo.svg`).toString('base64')}`;
const font = `data:font/woff2;base64,${readFileSync(`${root}site/fonts/unscore-sans.woff2`).toString('base64')}`;
const css = `
${readFileSync(`${root}extension/ui.css`, 'utf8').replace('light dark', 'light')}
@font-face { font-family: Mona; src: url(${font}); font-weight: 400 900; font-stretch: 100% 125%; }
body { font-family: Mona; width: 100vw; height: 100vh; overflow: hidden; display: grid; position: relative; }
h1 { font-weight: 850; font-stretch: 125%; letter-spacing: -0.035em; line-height: 1.02; }
p { color: var(--soft); line-height: 1.4; }
.brand { display: flex; align-items: center; gap: .4em; font-weight: 850; font-stretch: 125%; letter-spacing: -0.03em; }
.brand img { height: 1.7em; }
.paper { position: relative; background: #fff; border-block: 2px solid var(--line); --wiped: 50%; }
.paper svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.speech { stroke: var(--blue); stroke-width: 3; stroke-linecap: round; }
.score { color: var(--pink); fill: currentColor; clip-path: inset(0 0 0 var(--wiped)); }
.staff-lines { stroke: var(--ink); stroke-width: 1.6; }
.eraser { position: absolute; left: 50%; top: 50%; width: var(--size); height: calc(var(--size) * .61); border-radius: calc(var(--size) * .13); translate: -50% -50%; rotate: -12deg; background: linear-gradient(100deg, var(--pink) 0 52%, #2f5bff 52%); box-shadow: 0 0 0 calc(var(--size) * .055) #fff; }
.split { grid-template-columns: 1fr 1fr; align-items: center; gap: 70px; padding: 80px; background: linear-gradient(100deg, var(--paper) 0 54%, var(--back) 54.1%); }
.shot { border-radius: 20px; box-shadow: 0 24px 60px #1b214040; }
.split .shot { justify-self: center; }
.copy { display: grid; gap: 26px; } .copy h1 { font-size: 62px; } .copy p { font-size: 25px; } .copy .brand { font-size: 24px; margin-bottom: 30px; }
.lens { position: absolute; width: 170px; height: 170px; border-radius: 50%; border: 6px solid #fff; box-shadow: 0 16px 40px #1b214070; background-size: 2904px auto; left: 572px; top: 366px; background-position: -1888px -1454px; }`;
const brand = `<div class="brand"><img src="${logo}">Unscore</div>`;
const band = (size, height) => `${paper}<div class="eraser" style="--size:${size}px"></div></div>`.replace('class="paper"', `class="paper" style="height:${height}px"`);
const split = (title, text, shot, style, back) =>
  `<body class="split" style="--back:${back}"><div class="copy">${brand}<h1>${title}</h1><p>${text}</p></div><img class="shot" src="${image(shot)}" style="${style}"></body>`;
const cards = {
  'site/assets/og.png': [1200, 630, `<body style="align-content:space-between;padding:56px 0"><div style="padding:0 64px;display:grid;gap:26px">${brand.replace('brand"', 'brand" style="font-size:30px"')}<h1 style="font-size:78px">Remove background music. Keep the voice.</h1></div>${band(140, 250)}</body>`],
  'store/screenshot-1.png': [1280, 800, `<body style="align-content:space-between;padding:70px 0 80px"><div style="padding:0 80px;display:grid;gap:26px">${brand.replace('brand"', 'brand" style="font-size:28px"')}<h1 style="font-size:86px">Remove background music. Keep the voice.</h1><p style="font-size:27px">On YouTube and other sites, while you watch.</p></div>${band(150, 290)}<img class="shot" src="${image('store/source-popup.png')}" style="position:absolute;right:80px;bottom:44px;width:310px"></body>`],
  'store/screenshot-2.png': [1280, 800, `<body style="align-content:start;justify-items:center;text-align:center;padding-top:52px;gap:14px;background:linear-gradient(var(--paper) 0 52%, #2f5bff 52.1%)"><h1 style="font-size:64px">Starts by itself on YouTube</h1><p style="font-size:25px">The eraser in the player shows it's on. Click it to hear the original.</p><div style="position:relative;margin-top:14px"><img class="shot" src="${image('store/source-player.jpg')}" style="width:968px;display:block"><div class="lens" style="background-image:url(${image('store/source-player.jpg')})"></div></div></body>`],
  'store/screenshot-3.png': [1280, 800, split('Choose how much to remove', 'Move the slider, or hold the button to compare with the original.', 'store/source-strength.png', 'width:470px', '#ff6f96')],
  'store/screenshot-4.png': [1280, 800, split('Keeps going in other tabs', 'Leave the lecture playing and work elsewhere. Clean several tabs at once.', 'store/source-tabs.png', 'width:440px', '#2f5bff')],
  'store/screenshot-5.png': [1280, 800, split('Clean your own files', 'Open a video or recording, listen, and save the sound without the music. Nothing is uploaded.', 'store/source-file.png', 'width:620px;height:520px;object-fit:cover;object-position:0 79%', '#ff6f96')],
  'store/promo-small-440x280.png': [440, 280, `<body style="align-content:space-between;padding:26px 0"><div style="padding:0 28px;display:grid;gap:8px"><h1 style="font-size:46px">Unscore</h1><p style="font-size:18px;color:var(--ink);font-weight:600">Mute the music, keep the voice</p></div>${band(76, 118)}</body>`],
  'store/promo-marquee-1400x560.png': [1400, 560, `<body style="align-content:space-between;padding:56px 0"><div style="padding:0 80px;display:grid;gap:18px">${brand.replace('brand"', 'brand" style="font-size:28px"')}<h1 style="font-size:70px">Mute the music, keep the voice.</h1></div>${band(150, 250)}</body>`],
  'site/assets/icon-512.png': [512, 512, `<body style="background:none"><img src="${logo}" style="width:512px"></body>`],
};
const browser = await chromium.launch({ executablePath: process.env.CHROME });
for (const [file, [width, height, body]] of Object.entries(cards)) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<!doctype html><style>${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: root + file, omitBackground: file.includes('icon') });
  await page.close();
}
await browser.close();
