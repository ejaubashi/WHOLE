import { expect, test } from '@playwright/test';

test('pour, sculpt, freeze, relight and replay the same surface', async ({ page }) => {
  // Both pours have their own 20s deadline, in addition to the interactions.
  test.setTimeout(90_000);
  await page.goto('./gallery/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-phase', 'settled', { timeout: 20_000 });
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
  // Compare the sculpture itself. The controls and tooltips continue to
  // respond to hover and keyboard focus while the artwork is frozen.
  const frame = () => page.screenshot({ clip: { x: 150, y: 110, width: 500, height: 270 } });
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
  await expect(canvas).toHaveAttribute('data-phase', 'settled', { timeout: 20_000 });
  expect(await page.pageErrors()).toEqual([]);
});

test('one continuous canvas across studies, deep links and history', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./light/');
  await expect(page.getByRole('heading', { name: 'Light' })).toBeAttached();
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-phase', 'settled', { timeout: 20_000 });
  const original = await canvas.elementHandle();
  for (const word of ['Touch', 'Orbit', 'Bloom', 'Storm', 'Abyss', 'Aurora', 'Whole']) {
    await page.getByRole('link', { name: 'Next study, ' + word }).click();
    await expect(page.getByRole('heading', { name: word })).toBeAttached();
    expect(await canvas.evaluate((current, first) => current === first, original)).toBe(true);
    await expect(canvas).toHaveAttribute('data-phase', 'settled', { timeout: 20_000 });
    await expect(canvas).toHaveAttribute('data-study', word, { timeout: word === 'Abyss' || word === 'Aurora' ? 30_000 : 10_000 });
  }
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Aurora' })).toBeAttached();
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
  await page.goto('./gallery/');
  await expect(page.getByText('Still edition')).toBeVisible();
  await expect.poll(() => page.locator('picture img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('link', { name: /Next study/ }).click();
  await expect(page.locator('picture img')).toHaveAttribute('src', /light\.webp$/);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('./aurora/');
  await expect(page.getByText('Still edition')).toBeVisible();
  await expect.poll(() => page.locator('picture img').evaluate((img: HTMLImageElement) =>
    img.naturalWidth > 0 && img.currentSrc.endsWith('/aurora-portrait.webp'))).toBe(true);
  expect(await page.pageErrors()).toEqual([]);
});

test('the lab still reports real frames', async ({ page }) => {
  await page.goto('./lab/?backend=webgl&dur=1&scale=0.3');
  await page.waitForFunction(() => window.__wholeResult || window.__wholeError);
  expect(await page.evaluate(() => window.__wholeError)).toBeUndefined();
  expect(await page.evaluate(() => window.__wholeResult?.stats.frames.fps)).toBeGreaterThan(0);
});

test('film plays, pauses, seeks and returns to the custom word on the same canvas', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./touch/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-study', 'Touch');
  const first = await canvas.elementHandle();
  await page.getByRole('button', { name: 'Change text' }).click();
  await page.getByRole('textbox').fill('Rain');
  await page.getByRole('textbox').press('Enter');
  await page.getByRole('button', { name: /Play film/ }).click();
  await expect(canvas).toHaveAttribute('data-study', 'Whole');
  const range = page.getByRole('slider', { name: 'Film position' });
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Pause film' }).click();
  await range.press('End');
  await expect(canvas).toHaveAttribute('data-study', 'Aurora');
  await expect(page.getByRole('button', { name: 'Replay film' })).toBeVisible();
  await range.press('PageDown');
  await expect(range).toHaveAttribute('aria-valuetext', /Aurora/);
  await range.press('Home');
  await expect(canvas).toHaveAttribute('data-study', 'Whole');
  await expect(range).toHaveValue('0');
  await page.getByRole('button', { name: 'Resume film' }).click();
  await expect.poll(async () => Number(await range.inputValue())).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Play film/ })).toBeFocused();
  await expect(canvas).toHaveAttribute('data-study', 'Touch');
  await expect(page.getByRole('group', { name: /Still liquid sculpture, Rain/ })).toBeVisible();
  expect(await canvas.evaluate((current, original) => current === original, first)).toBe(true);
  expect(await page.pageErrors()).toEqual([]);
});

test('the mobile scene picker shows all eight stills and opens each new chapter', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./gallery/');
  const picker = page.getByRole('dialog', { name: 'Scenes' });
  for (const word of ['Orbit', 'Bloom', 'Storm', 'Abyss', 'Aurora']) {
    await page.getByRole('button', { name: 'Scenes' }).click();
    await expect(picker.getByRole('link')).toHaveCount(8);
    await expect.poll(() => picker.locator('img').evaluateAll((images: HTMLImageElement[]) =>
      images.every((image) => image.naturalWidth > 0))).toBe(true);
    await picker.getByRole('link', { name: new RegExp(word) }).click();
    await expect(picker).toBeHidden();
    await expect(page.locator('canvas')).toHaveAttribute('data-study', word);
    await expect(page.getByRole('heading', { name: word })).toBeAttached();
    await expect(page.getByRole('button', { name: /Play film/ })).toBeInViewport();
  }
  expect(await page.pageErrors()).toEqual([]);
});

test('Dive and Replay dive follow the droplet through the surface on one mobile canvas', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('./storm/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-study', 'Storm');
  const first = await canvas.elementHandle();
  const dive = page.getByRole('link', { name: /Dive, Next study, Abyss/ });
  await expect(dive).toBeInViewport();
  await dive.click();
  await expect(canvas).toHaveAttribute('data-dive', 'surface', { timeout: 25_000 });
  await expect(canvas).toHaveAttribute('data-dive', 'below');
  await expect(canvas).toHaveAttribute('data-study', 'Abyss');
  await page.getByRole('button', { name: 'Replay dive' }).click();
  await expect(canvas).toHaveAttribute('data-dive', 'fall');
  await expect(canvas).toHaveAttribute('data-dive', 'below', { timeout: 25_000 });
  expect(await canvas.evaluate((current, original) => current === original, first)).toBe(true);
  expect(await page.pageErrors()).toEqual([]);
});

test('Rise reaches an interactive Aurora and replays on the same mobile canvas', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 760 });
  const errors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('./abyss/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-study', 'Abyss');
  const first = await canvas.elementHandle();
  const rise = page.getByRole('link', { name: /Rise, Next study, Aurora/ });
  await expect(rise).toBeInViewport();
  await rise.click();
  await expect(canvas).toHaveAttribute('data-rise', 'surface', { timeout: 25_000 });
  await expect(canvas).toHaveAttribute('data-rise', 'sky');
  await expect(canvas).toHaveAttribute('data-study', 'Aurora');
  await expect(canvas).not.toHaveAttribute('data-rise', /.+/, { timeout: 20_000 });
  await page.mouse.move(80, 200);
  await page.mouse.down();
  await page.mouse.move(270, 160, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('group', { name: /Drag to paint the sky/ }).press('ArrowUp');
  await page.getByRole('button', { name: 'Replay rise' }).click();
  await expect(canvas).toHaveAttribute('data-rise', 'ascend');
  await expect(canvas).toHaveAttribute('data-rise', 'sky', { timeout: 25_000 });
  expect(await canvas.evaluate((current, original) => current === original, first)).toBe(true);
  expect(errors).toEqual([]);
  expect(await page.pageErrors()).toEqual([]);
});

test('the scene strip supports keyboard previews and keeps hidden custom lettering across scenes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1100, height: 680 });
  await page.goto('./gallery/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-study', 'Whole');
  const first = await canvas.elementHandle();
  const type = page.getByRole('button', { name: /Change text/ });
  await expect(type).toHaveAttribute('data-lettering', 'off');
  await type.click();
  await expect(page.getByRole('textbox')).toHaveValue('');
  await page.getByRole('textbox').fill('Pearl');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('group', { name: /Still liquid sculpture, Pearl/ })).toBeVisible();

  await type.click();
  await page.getByRole('button', { name: 'Hide lettering' }).click();
  await expect(type).toBeFocused();
  await expect(type).toHaveAttribute('data-lettering', 'off');
  const whole = page.getByRole('link', { name: 'Scene 01, Whole' });
  const aurora = page.getByRole('link', { name: 'Scene 08, Aurora' });
  await whole.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(aurora).toBeFocused();
  await expect(aurora).toHaveAttribute('data-preview', 'true');
  await expect(aurora.locator('.poses')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(canvas).toHaveAttribute('data-study', 'Aurora');
  await expect(aurora).toHaveAttribute('aria-current', 'page');
  await expect(type).toHaveAttribute('data-lettering', 'off');
  await aurora.press('Home');
  await expect(whole).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(canvas).toHaveAttribute('data-study', 'Whole');
  await type.click();
  await expect(page.getByRole('textbox')).toHaveValue('Pearl');
  await page.getByRole('button', { name: 'Show lettering' }).click();
  await expect(type).toHaveAttribute('data-lettering', 'on');
  await expect(page.getByRole('group', { name: /Still liquid sculpture, Pearl/ })).toBeVisible();
  expect(await canvas.evaluate((current, original) => current === original, first)).toBe(true);
  expect(await page.pageErrors()).toEqual([]);
});

test('the eight glass miniatures have transparent edges and only the inspected piece animates', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 600 });
  await page.goto('./gallery/');
  const strip = page.locator('.strip');
  const images = strip.locator('.miniature img');
  await expect(images).toHaveCount(8);
  const alpha = await images.evaluateAll(async (images: HTMLImageElement[]) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    await Promise.all(images.map(image => image.decode()));
    return images.map(image => {
      context.clearRect(0, 0, 64, 64);
      context.drawImage(image, 0, 0, 64, 64);
      const pixels = context.getImageData(0, 0, 64, 64).data;
      let clear = 0, solid = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] === 0) clear++;
        if (pixels[i]! > 220) solid++;
      }
      return { clear, solid };
    });
  });
  for (const { clear, solid } of alpha) {
    expect(clear).toBeGreaterThan(1000);
    expect(solid).toBeGreaterThan(350);
  }
  const bloom = strip.getByRole('link', { name: /Bloom/ });
  await bloom.hover();
  await expect(bloom.locator('.poses')).toHaveAttribute('data-ready', 'true');
  await expect(strip.locator('.poses')).toHaveCount(1);
  await expect(page).toHaveURL(/\/gallery\/$/);
  await page.getByRole('button', { name: 'Scenes' }).hover();
  await expect(strip.locator('[data-preview]')).toHaveCount(0);
  await expect(strip.locator('.poses')).toHaveCount(0);
});

test.describe('touch collection', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

  test('slide to inspect, release to choose, cancel to stay', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Touch sequences use Chromium input events');
    await page.goto('./gallery/');
    await expect(page.locator('canvas')).toHaveAttribute('data-study', 'Whole');
    const strip = page.locator('.strip');
    const { x, y, width, height } = (await strip.boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', index?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: index === undefined ? [] : [{ x: x + (index + .5) * width / 8, y: y + height / 2 }],
      });
    await touch('touchStart', 1);
    await touch('touchMove', 4);
    await expect(strip.locator('[data-preview]')).toHaveAttribute('aria-label', /Bloom/);
    await expect(page).toHaveURL(/\/gallery\/$/);
    await touch('touchEnd');
    await expect(page.locator('canvas')).toHaveAttribute('data-study', 'Bloom');
    await strip.getByRole('link', { name: /Abyss/ }).tap();
    await expect(page.locator('canvas')).toHaveAttribute('data-study', 'Abyss');
    await touch('touchStart', 3);
    await touch('touchCancel');
    await expect(strip.locator('[data-preview]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/abyss\/$/);
    expect(await page.pageErrors()).toEqual([]);
  });
});

test('film controls fade during playback, wake on movement and preview scenes without seeking', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.goto('./gallery/');
  await page.getByRole('button', { name: 'About' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Play film/ }).click();
  const transport = page.locator('.transport');
  await page.mouse.move(120, 100);
  await expect(transport).toHaveCSS('opacity', '0');
  // Wake the controls by moving to Pause itself. A separate locator click
  // can spend the entire idle period checking stability on a software GPU.
  const pause = (await page.getByRole('button', { name: 'Pause film' }).boundingBox())!;
  const x = pause.x + pause.width / 2, y = pause.y + pause.height / 2;
  await page.mouse.move(x, y);
  await expect(transport).toHaveCSS('opacity', '1');
  await page.mouse.click(x, y);
  await expect(page.getByRole('button', { name: 'Resume film' })).toBeVisible();
  const range = page.getByRole('slider', { name: 'Film position' });
  const position = await range.inputValue();
  const box = (await range.boundingBox())!;
  await range.hover({ position: { x: box.width * 0.96, y: box.height / 2 } });
  await expect(transport.locator('.preview')).toContainText('Aurora');
  await expect(range).toHaveValue(position);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Play film/ })).toBeFocused();
  expect(await page.pageErrors()).toEqual([]);
});
