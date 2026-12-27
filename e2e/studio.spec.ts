import { expect, test } from '@playwright/test';

test('pour, sculpt, freeze, relight and replay the same surface', async ({ page }) => {
  await page.goto('./');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-phase', 'settled');
  await page.mouse.move(450, 300);
  await page.mouse.down();
  await page.mouse.move(570, 260, { steps: 6 });
  await page.mouse.up();
  const stage = page.getByRole('group', { name: /Liquid sculpture/ });
  await stage.focus();
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.up('ArrowLeft');

  await page.getByRole('button', { name: 'Freeze' }).click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  const frame = () => page.screenshot({ clip: { x: 150, y: 120, width: 600, height: 360 } });
  const held = await frame();
  expect((await frame()).equals(held)).toBe(true);
  await page.getByRole('button', { name: 'Light' }).click();
  await page.getByRole('slider').press('Home');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('slider')).toBeHidden();
  await expect.poll(async () => (await frame()).equals(held)).toBe(false);

  const relit = await frame();
  await page.getByRole('button', { name: 'Change text' }).click();
  await page.getByRole('textbox').fill('glass');
  await page.getByRole('textbox').press('Enter');
  await expect(page.getByRole('textbox')).toBeHidden();
  await expect.poll(async () => (await frame()).equals(relit)).toBe(false);
  await page.getByRole('button', { name: 'Replay pour' }).click();
  await expect(canvas).toHaveAttribute('data-phase', 'pour');
  await expect(canvas).toHaveAttribute('data-phase', 'settled');
  expect(await page.pageErrors()).toEqual([]);
});

test('one continuous canvas across studies, deep links and history', async ({ page }) => {
  await page.goto('./light/');
  await expect(page.getByRole('heading', { name: 'Light' })).toBeAttached();
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-phase', 'settled');
  const original = await canvas.elementHandle();
  for (const word of ['Touch', 'Whole']) {
    await page.getByRole('link', { name: 'Next study, ' + word }).click();
    await expect(page.getByRole('heading', { name: word })).toBeAttached();
    expect(await canvas.evaluate((current, first) => current === first, original)).toBe(true);
    await expect(canvas).toHaveAttribute('data-phase', 'settled');
  }
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Touch' })).toBeAttached();
  expect(await canvas.evaluate((current, first) => current === first, original)).toBe(true);
  expect(await page.pageErrors()).toEqual([]);
});

test('mobile reduced motion starts still and the controls remain usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./touch/');
  await expect(page.locator('canvas')).toHaveAttribute('data-phase', 'settled');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeInViewport();
  await page.getByRole('button', { name: 'About' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('link', { name: /Previous study/ }).click();
  await expect(page.getByRole('heading', { name: 'Light' })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect(await page.pageErrors()).toEqual([]);
});

test('a browser without a graphics context gets a navigable still', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { value: undefined });
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...args]);
    };
  });
  await page.goto('./');
  await expect(page.getByText('Still edition')).toBeVisible();
  await expect.poll(() => page.locator('picture img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('link', { name: /Next study/ }).click();
  await expect(page.locator('picture img')).toHaveAttribute('src', /light\.webp$/);
  expect(await page.pageErrors()).toEqual([]);
});

test('the lab still reports real frames', async ({ page }) => {
  await page.goto('./lab/?backend=webgl&dur=1&scale=0.3');
  await page.waitForFunction(() => window.__wholeResult || window.__wholeError);
  expect(await page.evaluate(() => window.__wholeError)).toBeUndefined();
  expect(await page.evaluate(() => window.__wholeResult?.stats.frames.fps)).toBeGreaterThan(0);
});
