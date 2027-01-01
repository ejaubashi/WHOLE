import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { STUDIES } from '../src/core/film.ts';

const base = (process.env.BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const previewsOnly = process.argv.includes('--previews');
const names = process.argv.slice(2).filter(name => name !== '--previews');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
});
const toWebp = async (path, url) => {
  if (!url.startsWith('data:image/webp;base64,')) throw Error('WebP encoding unavailable');
  await writeFile(`public/${path}.webp`, Buffer.from(url.split(',')[1], 'base64'));
};

try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await mkdir('public/scenes', { recursive: true });
  await page.addInitScript(() => {
    // Capture in the frame that draws the still. The compositor discards
    // the WebGL drawing buffer before a subsequent screenshot could read it.
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = (draw) => raf((now) => {
      draw(now);
      const canvas = document.querySelector('canvas[data-phase=settled]');
      if (!canvas) return;
      if (!window.still) window.still = canvas.toDataURL('image/webp', 0.91);
      if (window.preview || !document.querySelector('[data-lettering=off]')) return;
      const thumb = document.createElement('canvas');
      thumb.width = 512;
      thumb.height = 320;
      const ctx = thumb.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      window.preview = thumb.toDataURL('image/webp', 0.88);
    });
  });
  for (const viewport of [{ width: 1920, height: 1200 }, { width: 900, height: 1920 }]) {
    const portrait = viewport.height > viewport.width;
    if (portrait && previewsOnly) continue;
    await page.setViewportSize(viewport);
    for (const { path, word } of STUDIES) {
      const name = word.toLowerCase();
      if (names.length && !names.includes(name)) continue;
      await page.goto(base + path);
      await page.waitForFunction(() => window.still);
      if (!previewsOnly) await toWebp(name + (portrait ? '-portrait' : ''), await page.evaluate(() => window.still));
      if (!portrait) {
        await page.getByRole('button', { name: /Change text/ }).click();
        await page.getByRole('button', { name: 'Hide lettering' }).click();
        await page.waitForFunction(() => window.preview);
        await toWebp('scenes/' + name, await page.evaluate(() => window.preview));
      }
      console.log(word, viewport.width, viewport.height);
    }
  }
} finally {
  await browser.close();
}
