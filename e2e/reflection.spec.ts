import { expect, test } from '@playwright/test';

test('pull a reflection back, then lift it into the next sculpture on the same canvas', async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width: 720, height: 480 });
  await page.goto('./gallery/');
  const canvas = page.locator('canvas');
  const first = await canvas.elementHandle();
  const pool = page.getByRole('button', { name: 'Lift reflection' });
  await expect(pool).toBeInViewport({ timeout: 25_000 });
  await expect(pool).toHaveAccessibleDescription(/Light/);
  const box = (await pool.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 22);
  await expect(canvas).toHaveAttribute('data-lift', 'held');
  await page.mouse.up();
  await expect(canvas).toHaveAttribute('data-lift', 'idle');
  await expect(page).toHaveURL(/\/gallery\/$/);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 94);
  await expect(canvas).toHaveAttribute('data-lift', 'held');
  await page.mouse.up();
  await expect(page).toHaveURL(/\/light\/$/);
  await expect(canvas).toHaveAttribute('data-study', 'Light', { timeout: 20_000 });
  await expect(pool).toHaveAccessibleDescription(/Touch/);
  expect(await canvas.evaluate((current, original) => current === original, first)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await pool.press('Enter');
  await expect(canvas).toHaveAttribute('data-study', 'Touch');
  await expect(canvas).toHaveAttribute('data-lift', 'idle');
  expect(await page.pageErrors()).toEqual([]);
});

test.describe('touch reflection', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('cancel a pull, lift with a finger, then tap while frozen', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Touch sequences use Chromium input events');
    test.setTimeout(75_000);
    await page.goto('./gallery/');
    const pool = page.getByRole('button', { name: 'Lift reflection' });
    const canvas = page.locator('canvas');
    await expect(pool).toBeInViewport({ timeout: 25_000 });
    const box = (await pool.boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', offset?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type, touchPoints: offset === undefined ? [] : [{ x: box.x + box.width / 2, y: box.y + box.height / 2 - offset }],
      });
    await touch('touchStart', 0);
    await touch('touchMove', 80);
    await expect(canvas).toHaveAttribute('data-lift', 'held');
    await touch('touchCancel');
    await expect(canvas).toHaveAttribute('data-lift', 'idle');
    await expect(page).toHaveURL(/\/gallery\/$/);

    await touch('touchStart', 0);
    await touch('touchMove', 118);
    await touch('touchEnd');
    await expect(canvas).toHaveAttribute('data-study', 'Light', { timeout: 20_000 });
    await page.getByRole('button', { name: 'Freeze' }).tap();
    await pool.tap();
    await expect(canvas).toHaveAttribute('data-study', 'Touch');
    await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
    expect(await page.pageErrors()).toEqual([]);
  });
});
