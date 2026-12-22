import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';

// «Кольори сайту» end to end (task site-colours): the owner picks the main colour in the admin, the
// preview shows it before the save, a colour whose text would be hard to read is refused, and the
// storefront takes the colour by day and at night. It runs on a production build with the owner of
// tests/e2e/seed.ts, and gives the store its own colours back.

const owner = { email: 'owner@example.com', password: 'e2e-owner-password' };

const asOwner = async (request: APIRequestContext) => {
  const login = await request.post('/api/users/login', { data: owner });
  expect(login.ok()).toBe(true);
  const { token } = await login.json();
  return { Authorization: `JWT ${token}` };
};

const token = (page: Page, name: string) =>
  page.evaluate(
    (property) =>
      getComputedStyle(document.documentElement)
        .getPropertyValue(property)
        .trim(),
    name,
  );

// What /canvas writes beside a colour's name is the colour it is painted with, in the theme shown.
const canvasNamesItsColours = async (page: Page) => {
  await page.goto('/canvas');
  const colours = await page
    .locator('section', { has: page.getByRole('heading', { name: 'Кольори' }) })
    .getByRole('listitem')
    .evaluateAll((items) =>
      (items as HTMLElement[]).map((item) => {
        const [red, green, blue] = getComputedStyle(item.children[0])
          .backgroundColor.match(/\d+/g)!
          .map((channel) => Number(channel).toString(16).padStart(2, '0'));
        return {
          written: item.innerText.match(/\(.*\)/)?.[0],
          painted: `(#${red}${green}${blue})`,
        };
      }),
    );
  expect(colours.length).toBeGreaterThan(10);
  for (const { written, painted } of colours) expect(written).toBe(painted);
};

test('the owner’s main colour reaches the storefront by day and at night, and unreadable text is refused', async ({
  page,
  request,
}) => {
  const headers = await asOwner(request);
  try {
    const refused = await request.post('/api/globals/site-colours', {
      data: { primary: '#a8b89c' },
      headers,
    });
    expect(refused.status()).toBe(400);
    // The body always names the field; the reason comes with it in some runs but not after the
    // accounts' tests in the same server, so the reason itself is tests/palette.test.ts's.
    expect(await refused.text()).toContain('Основний колір');

    expect(
      (await page.request.post('/api/users/login', { data: owner })).ok(),
    ).toBe(true);
    // Typed before hydration, Payload's field would lose it.
    await page.goto('/admin/globals/site-colours', {
      waitUntil: 'networkidle',
    });
    await page.locator('#field-primary').fill('#7a3b4f');
    await expect(page.getByText('У кошик').first()).toHaveCSS(
      'background-color',
      'rgb(122, 59, 79)',
    );
    const saved = page.waitForResponse(
      (response) =>
        response.url().includes('/api/globals/site-colours') &&
        response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Зберегти' }).click();
    expect((await saved).status()).toBe(200);

    // The storefront in a page of its own: the admin's form is never asked to be left.
    const store = await page.context().newPage();
    await store.goto('/');
    expect(await token(store, '--primary')).toBe('#7a3b4f');
    expect(await token(store, '--background')).toBe('#faf7fb');
    // The header and the footer stand on it, by day and at night.
    const grounds = async () => {
      for (const role of ['banner', 'contentinfo'] as const)
        await expect(store.getByRole(role)).toHaveCSS(
          'background-color',
          'rgb(122, 59, 79)',
        );
    };
    await grounds();
    await canvasNamesItsColours(store);
    await store.evaluate(() => localStorage.setItem('theme', 'dark'));
    await store.reload();
    // The dark theme's main colour, mixed from the new one.
    expect(await token(store, '--primary')).toBe('#c7acb6');
    await grounds();
    await canvasNamesItsColours(store);
    // The current language keeps its ground under the pointer, or its light text would lie on the pink.
    // On a phone it is in the menu's sheet, not on the strip.
    await store.setViewportSize({ width: 1280, height: 800 });
    const language = store
      .getByRole('banner')
      .getByRole('link', { name: 'UA' });
    await language.hover();
    await expect(language).toHaveCSS('background-color', 'rgb(122, 59, 79)');
    await store.evaluate(() => localStorage.removeItem('theme'));
    await store.close();
  } finally {
    const reset = await request.post('/api/globals/site-colours', {
      data: { primary: null, background: null },
      headers,
    });
    expect(reset.status()).toBe(200);
  }

  const store = await page.context().newPage();
  await store.goto('/');
  expect(await token(store, '--primary')).toBe('#4b1d3f');
});
