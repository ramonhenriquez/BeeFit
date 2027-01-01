// Render the BeeMark logo into Android launcher icons (legacy, round and adaptive foreground).
// Usage: node scripts/android-icons.mjs   (requires Playwright Chromium: npx playwright install chromium)
import { chromium } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { BG, beeSvg } from './bee-svg.mjs';

const svg = (px, scale, round, bg) => beeSvg(px, scale, bg ? (round ? 'round' : 'rounded') : null);
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const res = new URL('../android/app/src/main/res/', import.meta.url);

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(markup, px, file) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup}</body></html>`);
  await page.screenshot({ path: new URL(file, res).pathname.replace(/^\/([A-Za-z]:)/, '$1'), omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
}
for (const [d, px] of Object.entries(sizes)) {
  await render(svg(px, 0.84, false, true), px, `mipmap-${d}/ic_launcher.png`);
  await render(svg(px, 0.78, true, true), px, `mipmap-${d}/ic_launcher_round.png`);
  // Adaptive foreground is 108dp with a 66dp safe zone: keep the mark within ~60%.
  const fg = Math.round(px * 108 / 48);
  await render(svg(fg, 0.6, false, false), fg, `mipmap-${d}/ic_launcher_foreground.png`);
}
// Splash screens: bee centred on the brand background, same size as Capacitor's placeholders.
for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const file = new URL(`${dir}/splash.png`, res);
  if (!existsSync(file)) continue;
  const head = readFileSync(file);
  const w = head.readUInt32BE(16); const h = head.readUInt32BE(20);
  const m = Math.round(Math.min(w, h) * 0.35);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${BG};display:grid;place-items:center;height:100vh">${svg(m, 1, false, false)}</body></html>`);
  await page.screenshot({ path: new URL(`${dir}/splash.png`, res).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
}
await browser.close();
console.log('Android icons written.');
