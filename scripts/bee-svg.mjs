// BeeMark logo as standalone SVG markup, shared by the Android and PWA icon scripts.
import { readFileSync } from 'node:fs';

export const BG = '#FFF4C2';
const src = readFileSync(new URL('../src/components/BeeMark.tsx', import.meta.url), 'utf8');
const inner = src.slice(src.indexOf('<path'), src.lastIndexOf('</svg>'))
  .replace(/strokeWidth=/g, 'stroke-width=').replace(/strokeLinejoin=/g, 'stroke-linejoin=').replace(/strokeLinecap=/g, 'stroke-linecap=');

/** shape: 'rounded' | 'round' | 'square' (full bleed) | null (transparent). */
export const beeSvg = (px, scale, shape) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64">
  ${shape === 'round' ? `<circle cx="32" cy="32" r="32" fill="${BG}"/>` : shape === 'rounded' ? `<rect width="64" height="64" rx="12" fill="${BG}"/>` : shape === 'square' ? `<rect width="64" height="64" fill="${BG}"/>` : ''}
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${inner}</g></svg>`;
