import { expect, test } from '@playwright/test';

test('a visit from Whole can cast an opening and reveal both films without WebGL', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Menu' }).click();
  const link = page.getByRole('link', { name: 'The Ninth' });
  await expect(link).toBeInViewport();
  await link.click();
  await expect(page.getByRole('heading', { name: 'The Ninth' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  const headerBottom = await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom);
  const studyTop = await page.locator('#eyebrow').evaluate(el => el.getBoundingClientRect().top);
  expect(studyTop).toBeGreaterThanOrEqual(headerBottom);
  await page.getByRole('button', { name: 'Make yours' }).click();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Your cast')).toBeVisible();
  await page.getByRole('button', { name: /02.*Across/ }).click();
  await expect(page.getByText('The cross section')).toBeVisible();
  await page.getByRole('button', { name: /On paper/ }).click();
  await expect(page.getByRole('button', { name: 'Across', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Show interlaced print' }).click();
  await expect(page.getByText('ALL FRAMES')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.locator('#sheets svg')).toHaveCount(2);
  await page.getByRole('link', { name: 'Return to WHOLE' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(link).toBeVisible();
  expect(await page.pageErrors()).toEqual([]);
});
