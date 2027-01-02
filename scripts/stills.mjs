import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { STUDIES } from '../src/core/film.ts';

const base = (process.env.BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const names = process.argv.slice(2).filter(name => !name.startsWith('--'));
const studies = STUDIES.filter(study => !names.length || names.includes(study.word.toLowerCase()));
if (!studies.length) throw Error('No matching studies');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
});
const toWebp = async (path, url) => {
  if (!url.startsWith('data:image/webp;base64,')) throw Error('WebP encoding unavailable');
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  await writeFile(`public/${path}.webp`, bytes);
  console.log(path, bytes.length);
};

try {
  if (!process.argv.includes('--posters')) {
    await mkdir('public/scenes', { recursive: true });
    const result = await build({
      configFile: false, logLevel: 'error', resolve: { alias: { '@': resolve('src') } },
      build: { write: false, lib: { entry: resolve('scripts/miniatures.mjs'), name: 'Miniatures', formats: ['iife'] } },
    });
    const page = await browser.newPage();
    await page.exposeFunction('saveWebp', toWebp);
    await page.addScriptTag({ content: result[0].output.find(file => file.type === 'chunk').code });
    await page.evaluate(names => window.Miniatures.render(names), names);
    await page.close();
  }
  if (!process.argv.includes('--previews')) {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      // Read the settled pixels before the compositor discards the buffer.
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (draw) => raf((now) => {
        draw(now);
        const canvas = document.querySelector('canvas[data-phase=settled]');
        if (!canvas || window.still || !document.querySelector('[data-lettering=off]')) return;
        window.still = canvas.toDataURL('image/webp', 0.91);
      });
    });
    for (const viewport of [{ width: 1920, height: 1200 }, { width: 900, height: 1920 }]) {
      await page.setViewportSize(viewport);
      for (const { path, word } of studies) {
        await page.goto(base + path);
        await page.waitForFunction(() => window.still);
        const name = word.toLowerCase() + (viewport.height > viewport.width ? '-portrait' : '');
        await toWebp(name, await page.evaluate(() => window.still));
      }
    }
  }
} finally {
  await browser.close();
}
