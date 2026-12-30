import { expect, test } from '@playwright/test';

test('turn the homepage glass, play the study, and return from the original gallery', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const dial = page.getByRole('slider', { name: 'Turn the sculpture' });
  await expect(page.locator('#glass')).toHaveAttribute('data-ready', 'webgl', { timeout: 20000 });
  await expect(dial).toHaveValue('34');
  await page.mouse.move(450, 300);
  await page.mouse.down();
  await page.mouse.move(110, 300);
  await page.mouse.up();
  await expect(dial).toHaveValue('0');
  await dial.press('End');
  await expect(dial).toHaveAttribute('aria-valuetext', 'WHOLE mark');
  const play = page.getByRole('button', { name: /Play study/ });
  await play.click();
  await expect(page.getByRole('button', { name: 'Exit study' })).toBeVisible();
  await expect
    .poll(() => page.locator('progress').evaluate(p => (p as HTMLProgressElement).value))
    .toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(dial).toHaveValue('90');
  await expect(play).toBeFocused();
  await page.getByRole('button', { name: 'Scenes' }).click();
  const scenes = page.getByRole('navigation', { name: 'Choose a scene' });
  await expect(scenes.getByRole('link')).toHaveCount(8);
  await scenes.getByRole('link', { name: /01.*Whole/ }).click();
  await expect(page).toHaveURL(/\/gallery\/$/);
  await expect(page.getByRole('button', { name: /Play film/ })).toBeEnabled({ timeout: 20000 });
  await page.getByRole('link', { name: 'Whole home' }).click();
  await expect(dial).toHaveValue('34');
  await expect(page.locator('#ticks i').first()).toHaveCSS('position', 'static');
  expect(await page.pageErrors()).toEqual([]);
});

test('the mobile dial and the Light link work without graphics acceleration', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
  });
  await page.goto('./');
  const pose = page.locator('#plate img');
  await expect(pose).toBeVisible();
  await page.getByRole('button', { name: 'Show the letter O' }).click();
  await expect(pose).toHaveAttribute('src', /\/turn\/0\.webp$/);
  await page.getByRole('button', { name: 'Show the WHOLE mark' }).click();
  await expect(pose).toHaveAttribute('src', /\/turn\/90\.webp$/);
  await expect.poll(() => pose.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('link', { name: 'Next scene, Light' }).click();
  await expect(page).toHaveURL(/\/light\/$/);
  expect(await page.pageErrors()).toEqual([]);
});
