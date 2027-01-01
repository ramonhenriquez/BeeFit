// Render PWA / Apple touch icons from the BeeMark logo into pwa/icons.
// Usage: node scripts/pwa-icons.mjs   (requires Playwright Chromium)
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { beeSvg } from './bee-svg.mjs';

const out = (f) => fileURLToPath(new URL(`../pwa/icons/${f}`, import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage();
// Full-bleed squares: iOS and Android apply their own corner masks.
for (const [file, px, scale] of [['apple-touch-icon.png', 180, 0.8], ['icon-192.png', 192, 0.8], ['icon-512.png', 512, 0.8], ['maskable-512.png', 512, 0.6]]) {
  await page.setViewportSize({ width: px, height: px });
  await page.setContent(`<html><body style="margin:0">${beeSvg(px, scale, 'square')}</body></html>`);
  await page.screenshot({ path: out(file), clip: { x: 0, y: 0, width: px, height: px } });
}
await browser.close();
console.log('PWA icons written.');
