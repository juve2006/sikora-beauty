import { type APIRequestContext, expect, test } from '@playwright/test';
import sharp from 'sharp';

import en from '../../messages/en.json' with { type: 'json' };
import uk from '../../messages/uk.json' with { type: 'json' };
import { contrast } from '../../src/lib/palette';

// The block «Тип шкіри» on a page the owner makes, and on /canvas. It runs on a production build with
// tests/e2e/seed.ts, whose only product in stock is a serum for dry skin alone. What it changes it
// changes as the owner, over the API, so the cached pages follow, and puts back.

const owner = { email: 'owner@example.com', password: 'e2e-owner-password' };
const signIn = async (api: APIRequestContext) =>
  expect((await api.post('/api/users/login', { data: owner })).ok()).toBe(true);

test('a skin type shows its routine, and the block is gone with nothing to show', async ({
  page,
}, { project }) => {
  const api = page.request;
  await signIn(api);
  const id = `${project.name}-${Date.now()}`;
  const made: string[] = [];
  const create = async (collection: string, data: object) => {
    const saved = await api.post(`/api/${collection}`, { data });
    expect(saved.status(), await saved.text()).toBe(201);
    const { doc } = await saved.json();
    made.unshift(`/api/${collection}/${doc.id}`);
    return doc;
  };
  const find = async (collection: string, slug: string) => {
    const found = await api.get(
      `/api/${collection}?where[slug][equals]=${slug}&depth=0`,
    );
    return (await found.json()).docs[0];
  };
  const serum = await find('products', 'e2e-serum');
  const stock = async (product: number, availability: string) =>
    expect(
      (
        await api.patch(`/api/products/${product}`, { data: { availability } })
      ).ok(),
    ).toBe(true);
  const finder = async (enabled: boolean) =>
    expect(
      (await api.post('/api/globals/care-finder', { data: { enabled } })).ok(),
    ).toBe(true);

  try {
    // Newer than the seed's serum and for dry skin too, but not for it alone.
    const both = await create('products', {
      name: `Для двох типів ${id}`,
      slug: `both-${id}`,
      brand: serum.brand,
      categories: serum.categories,
      skinTypes: [
        (await find('skin-types', 'dry')).id,
        (await find('skin-types', 'oily')).id,
      ],
      price: 50000,
      volume: 30,
      volumeUnit: 'ml',
      availability: 'in_stock',
      _status: 'published',
    });
    const block = {
      blockType: 'skinType',
      title: `Який тип ${id}`,
      text: 'Кілька слів.',
    };
    const banner = { blockType: 'hero', title: `Банер ${id}` };
    const [slug, alone] = [`skin-${id}`, `alone-${id}`];
    const untitled = await api.post('/api/pages', {
      data: { title: id, slug, blocks: [{ ...block, title: '' }] },
    });
    expect(untitled.status()).toBe(400);
    const saved = await create('pages', {
      title: id,
      slug,
      blocks: [block, banner],
    });
    const english = { title: `What type ${id}`, text: 'A few words.' };
    const translated = await api.patch(`/api/pages/${saved.id}?locale=en`, {
      data: {
        title: id,
        blocks: [{ ...saved.blocks[0], ...english }, saved.blocks[1]],
      },
    });
    expect(translated.ok(), await translated.text()).toBe(true);
    await create('pages', { title: id, slug: alone, blocks: [block] });
    // Added in the English admin, to a page that is there in Ukrainian: a save asks for its own
    // language's title only.
    const half = await create('pages', {
      title: id,
      slug: `half-${id}`,
      blocks: [{ blockType: 'text', title: 'Текст', text: 'Текст.' }],
    });
    const added = await api.patch(`/api/pages/${half.id}?locale=en`, {
      data: {
        title: id,
        blocks: [{ ...block, ...english }, { ...half.blocks[0] }],
      },
    });
    expect(added.ok(), await added.text()).toBe(true);
    await create('posts', {
      title: `Запис ${id}`,
      slug,
      blocks: [block],
      _status: 'published',
    });

    const title = page.getByRole('heading', { level: 1 });
    const types = page.getByRole('group', { name: uk.Page.skinType.label });
    const type = (name: string) =>
      types.getByRole('button', { name, exact: true });
    const routine = (name: string) => page.getByRole('list', { name });
    await page.goto(`/${slug}`);
    await expect(title).toHaveText([block.title]);
    await expect(page.getByText(block.text)).toBeVisible();
    // The block runs into the header with no line between them, wherever in a pixel the header ends.
    for (let eighth = 0; eighth < 8; eighth++) {
      const bottom = await page.getByRole('banner').evaluate((header, rest) => {
        header.style.paddingBottom = `${rest}px`;
        return header.getBoundingClientRect().bottom;
      }, eighth / 8);
      const seam = await page.screenshot({
        clip: {
          x: 0,
          y: Math.floor(bottom) - 3,
          width: page.viewportSize()!.width,
          height: 6,
        },
      });
      const { channels } = await sharp(seam).removeAlpha().stats();
      expect(
        Math.max(...channels.map(({ min, max }) => max - min)),
        `the header ends at ${bottom}`,
      ).toBeLessThanOrEqual(1);
    }
    // No product is for the other two.
    await expect(types.getByRole('button')).toHaveText(['Суха', 'Жирна']);
    await expect(type('Суха')).toHaveAttribute('aria-pressed', 'true');
    const steps = routine('Суха').getByRole('listitem');
    await expect(steps).toHaveCount(5);
    await expect(steps.nth(2)).toContainText(serum.name);
    await expect(steps.nth(3)).toContainText(uk.Finder.emptyStep);

    // Another type's routine starts at its first step, wherever this one was left.
    await routine('Суха').evaluate((row) => row.scrollTo(900, 0));
    await type('Жирна').click();
    await expect(type('Жирна')).toHaveAttribute('aria-pressed', 'true');
    await expect(type('Суха')).toHaveAttribute('aria-pressed', 'false');
    await expect(routine('Суха')).toHaveCount(0);
    await expect(routine('Жирна')).not.toContainText(serum.name);
    expect(await routine('Жирна').evaluate((row) => row.scrollLeft)).toBe(0);
    await expect(
      routine('Жирна').getByRole('link', { name: both.name }),
    ).toHaveAttribute('href', `/product/${both.slug}`);
    await routine('Жирна')
      .getByRole('button', { name: `У кошик: ${both.name}`, exact: true })
      .click();
    await expect(
      routine('Жирна').getByRole('link', { name: `У кошику: ${both.name}` }),
    ).toBeFocused();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()!.width);
    const start = page
      .getByRole('main')
      .getByRole('link', { name: uk.Finder.start });
    await expect(start).toHaveAttribute('href', '/care-finder');

    // The first of the two links with its name; the other goes to the cart.
    await routine('Жирна')
      .getByRole('link', { name: both.name })
      .first()
      .click();
    await expect(title).toHaveText([both.name]);

    await page.goto(`/en/${slug}`);
    await expect(title).toHaveText([english.title]);
    await expect(page.getByText(english.text)).toBeVisible();
    await expect(
      page
        .getByRole('group', { name: en.Page.skinType.label })
        .getByRole('button', { pressed: true }),
    ).toHaveText('Dry');

    await page.goto(`/half-${id}`);
    await expect(title).toHaveText([id]);

    // A post keeps its own title.
    await page.goto(`/blog/${slug}`);
    await expect(title).toHaveText([`Запис ${id}`]);
    await expect(
      page.getByRole('heading', { level: 2, name: block.title }),
    ).toBeVisible();

    // The finder off takes away the way to it, not the routine.
    await finder(false);
    await page.goto(`/${slug}`);
    await expect(routine('Суха')).toContainText(serum.name);
    await expect(page.getByText(uk.Page.skinType.disclaimer)).toBeVisible();
    await expect(page.getByText(uk.Page.skinType.unsure)).toHaveCount(0);
    await expect(start).toHaveCount(0);

    // Nothing in stock: the next block opens the page, or its own title does.
    await stock(serum.id, 'out_of_stock');
    await stock(both.id, 'out_of_stock');
    await page.goto(`/${slug}`);
    await expect(title).toHaveText([banner.title]);
    await expect(types).toHaveCount(0);
    await page.goto(`/${alone}`);
    await expect(title).toHaveText([id]);
  } finally {
    await finder(true);
    await stock(serum.id, 'in_stock');
    for (const path of made) await api.delete(path);
  }
});

// On /canvas, five steps and the most an admin can add, one with a long name and one with no product.
for (const [colorScheme, path] of [
  ['light', '/canvas'],
  ['dark', '/en/canvas'],
] as const)
  test(`a routine's steps are readable and stand on one board, ${colorScheme}, ${path}`, async ({
    page,
  }) => {
    await signIn(page.request);
    await page.emulateMedia({ colorScheme });
    await page.goto(path);
    const { wrong, strips } = await page.evaluate(() => {
      const hex = (element: Element) => {
        const context = document.createElement('canvas').getContext('2d')!;
        context.fillStyle = getComputedStyle(element).backgroundColor;
        return context.fillStyle;
      };
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.color = 'var(--shelf-foreground)';
      const text = getComputedStyle(probe).color;
      const found: string[] = [];
      const strips: string[][] = [];
      const rows = document.querySelectorAll('ol.snap-x');
      if (rows.length !== 2) found.push(`${rows.length} routines`);
      for (const row of rows) {
        const strip = row.previousElementSibling!;
        strips.push([
          hex(strip.querySelector('[aria-pressed=true]')!),
          hex(strip),
        ]);
        for (const button of strip.querySelectorAll('button'))
          if (button.getBoundingClientRect().right > window.innerWidth)
            found.push(`«${button.textContent}» runs out of the page`);
        const boards = new Set<number>();
        for (const step of row.children) {
          const place = step.getBoundingClientRect();
          const board = step
            .querySelector('div.bg-primary')!
            .getBoundingClientRect();
          boards.add(Math.round(board.top));
          if (Math.abs(board.width - place.width) > 1)
            found.push(`a board of ${board.width} in ${place.width}`);
          for (const element of step.querySelectorAll('h2, h3, p, s, span')) {
            const words = [...element.childNodes].filter(
              (node) => node.nodeType === Node.TEXT_NODE,
            );
            if (!words.length || element.closest('.sr-only, button')) continue;
            const { color } = getComputedStyle(element);
            if (color !== text) found.push(`«${element.textContent}» ${color}`);
            const range = document.createRange();
            range.selectNodeContents(element);
            const { left, right } = range.getBoundingClientRect();
            if (left < place.left - 1 || right > place.right + 1)
              found.push(`«${element.textContent}» runs out of its step`);
          }
        }
        if (boards.size !== 1) found.push(`${boards.size} heights of boards`);
      }
      return { wrong: found, strips };
    });
    expect(wrong).toEqual([]);
    for (const [pressed, strip] of strips)
      expect(contrast(pressed, strip)).toBeGreaterThan(3);

    // Two steps still make a board as wide as the page, at a width where five would scroll.
    await page.setViewportSize({ width: 900, height: 800 });
    const block = page.locator('section:has(> ol)').first();
    await block.getByRole('button').nth(2).click();
    await expect(block.getByRole('listitem')).toHaveCount(2);
    expect(
      await block.getByRole('list').evaluate((row) => {
        const { right } = row.lastElementChild!.getBoundingClientRect();
        return right - row.getBoundingClientRect().right;
      }),
    ).toBeGreaterThan(-1);
  });
