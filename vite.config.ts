/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** GitHub Pages only: installable PWA tags and a service worker precaching this build's files. */
function pwa(): Plugin {
  return {
    name: 'beefit-pwa',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'link', attrs: { rel: 'manifest', href: 'manifest.webmanifest' }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: 'BeeFit' }, injectTo: 'head' },
    ],
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => f !== 'sw.js');
      const files = ['./', './index.html', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
        ...built.filter((f) => f.startsWith('assets/')).map((f) => `./${f}`)];
      const version = createHash('sha256').update(files.join('|')).update(JSON.stringify(Object.values(bundle).map((c) => ('code' in c ? c.code : String(c.source))))).digest('hex').slice(0, 12);
      const code = readFileSync('scripts/sw-template.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}

// Keep the portable build; the single-file plugin overrides base, so omit it for Pages.
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/BeeFit/' : './',
  // The portable/Capacitor build gets no manifest or service worker.
  plugins: mode === 'pages' ? [react(), pwa()] : [react(), viteSingleFile()],
  publicDir: mode === 'pages' ? 'pwa' : false,
  test: { globals: true, environment: 'node', include: ['src/**/*.test.{ts,tsx}'], css: { include: /styles\.css/ } },
}));
