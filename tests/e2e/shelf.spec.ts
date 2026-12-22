import { expect, test } from '@playwright/test';
import sharp from 'sharp';

// A products block as a shelf and as the showcase: on a page the owner makes, and in every colour on
// /canvas. It runs on a production build with the owner of tests/e2e/seed.ts, and takes away what it
// made: the other tests count the catalog.

const owner = { email: 'owner@example.com', password: 'e2e-owner-password' };

test('a page shows a shelf and a showcase of what is in stock', async ({
  page,
}, { project }) => {
  const api = page.request;
  expect((await api.post('/api/users/login', { data: owner })).ok()).toBe(true);
  const made: string[] = [];
  const id = `${project.name}-${Date.now()}`;
  const create = async (collection: string, data: object) => {
    const saved = await api.post(`/api/${collection}`, { data });
    expect(saved.status(), await saved.text()).toBe(201);
    const { doc } = await saved.json();
    made.unshift(`/api/${collection}/${doc.id}`);
    return doc;
  };
  const upload = async (name: string, alpha: number, cutout?: number) => {
    const picture = sharp({
      create: {
        width: 120,
        height: 270,
        channels: 4,
        background: { r: 90, g: 30, b: 80, alpha },
      },
    });
    const saved = await api.post('/api/media', {
      multipart: {
        file: {
          name: `${name}-${id}.png`,
          mimeType: 'image/png',
          buffer: await picture.png().toBuffer(),
        },
        _payload: JSON.stringify({ alt: name, cutout }),
      },
    });
    expect(saved.status(), await saved.text()).toBe(201);
    const { doc } = await saved.json();
    made.unshift(`/api/media/${doc.id}`);
    return doc.id as number;
  };

  try {
    const { docs } = await (
      await api.get('/api/categories?where[slug][equals]=face-creams&depth=0')
    ).json();
    const [category] = docs;
    const brand = await create('brands', {
      name: `Бренд ${id}`,
      slug: `brand-${id}`,
    });
    const cutout = await upload('cut', 0.5);
    const photos = [await upload('bottle', 1, cutout), await upload('jar', 1)];
    const product = (name: string, images: number[], availability: string) =>
      create('products', {
        name: `${name} ${id}`,
        slug: `${availability}-${images[0] ?? 0}-${id}`,
        brand: brand.id,
        categories: [category.id],
        images,
        price: 50000,
        volume: 30,
        volumeUnit: 'ml',
        availability,
        _status: 'published',
      });
    const bottle = await product('Флакон', [photos[0]], 'in_stock');
    const jar = await product('Баночка', [photos[1]], 'in_stock');
    const gone = await product('Немає', [], 'out_of_stock');
    // With it the row is wider than a phone.
    const tube = await product('Тюбик', [], 'in_stock');

    const shelf = {
      blockType: 'products',
      look: 'shelf',
      title: `Полиця ${id}`,
      collection: 'category',
      category: category.id,
      limit: 12,
    };
    const incomplete = await api.post('/api/pages', {
      data: {
        title: id,
        slug: `half-${id}`,
        blocks: [{ ...shelf, category: undefined }],
      },
    });
    expect(incomplete.status()).toBe(400);
    const slug = `shelf-${id}`;
    await create('pages', {
      title: id,
      slug,
      blocks: [
        shelf,
        {
          blockType: 'products',
          look: 'showcase',
          title: `Вітрина ${id}`,
          text: 'Кілька слів поруч.',
          collection: 'brand',
          brand: brand.id,
          limit: 5,
        },
        { ...shelf, title: `Порожня ${id}`, collection: 'sets' },
      ],
    });

    await page.goto(`/${slug}`);
    const row = page.locator('section', {
      has: page.getByRole('heading', { name: shelf.title }),
    });
    await expect(row.getByRole('link', { name: bottle.name })).toBeVisible();
    await expect(row.getByRole('link', { name: jar.name })).toBeVisible();
    await expect(page.getByText(gone.name)).toHaveCount(0);
    await expect(page.getByText(`Порожня ${id}`)).toHaveCount(0);
    // The bottle stands without its background, the jar on its marked photo. The name is printed
    // under it, so a reader is not told it by the photo too.
    const photo = (name: string) =>
      row.getByRole('link', { name }).locator('img[alt=""]');
    const cut = photo(bottle.name);
    await expect(cut).toHaveAttribute('src', /cut-/);
    await expect
      .poll(() => cut.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(photo(jar.name)).toHaveAttribute('src', /api%2Fphoto/);

    await row
      .getByRole('button', { name: `У кошик: ${bottle.name}`, exact: true })
      .click();
    await expect(
      row.getByRole('link', { name: `У кошику: ${bottle.name}`, exact: true }),
    ).toBeFocused();

    const showcase = page.locator('section', {
      has: page.getByRole('heading', { name: `Вітрина ${id}` }),
    });
    await expect(showcase).toContainText('Кілька слів поруч.');
    await expect(
      showcase.getByRole('link', { name: /^Дивитися всі\s*: Вітрина/ }),
    ).toHaveAttribute('href', `/brand/${brand.slug}`);
    await expect(
      showcase.getByRole('link', { name: jar.name }),
    ).toHaveAttribute('href', `/product/${jar.slug}`);
    // No photo at all, and no name printed: a reader hears it all the same.
    await expect(showcase.getByRole('link', { name: tube.name })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()!.width);

    // The linked page has the one out of stock too, as the shelf's count says.
    await expect(row).toContainText('4 засоби');
    await row.getByRole('link', { name: /^Дивитися всі\s*: Полиця/ }).click();
    await expect(page).toHaveURL(/\/catalog\/face-creams$/);
    await expect(page.getByText(gone.name)).toBeVisible();
  } finally {
    for (const path of made) await api.delete(path);
  }
});

// Every text on a coloured surface takes that surface's own colour, whichever name it reads and in
// either theme; none runs out of its product's place or covers another, in the longest row, with the
// longest brand and with a price crossed out; and no row makes the page wider.
for (const [colorScheme, path] of [
  ['light', '/canvas'],
  ['dark', '/en/canvas'],
] as const)
  test(`a shelf's texts are readable on every surface, ${colorScheme}, ${path}`, async ({
    page,
  }) => {
    const login = await page.request.post('/api/users/login', { data: owner });
    expect(login.ok()).toBe(true);
    await page.emulateMedia({ colorScheme });
    await page.goto(path);
    const wrong = await page.evaluate(() => {
      const token = (name: string) => {
        const probe = document.body.appendChild(document.createElement('i'));
        probe.style.color = `var(--${name})`;
        const { color } = getComputedStyle(probe);
        probe.remove();
        return color;
      };
      const found: string[] = [];
      for (const [selector, name] of [
        ['.bg-shelf\\/20', 'shelf-foreground'],
        ['.bg-shelf\\/45', 'shelf-foreground'],
        ['.bg-highlight', 'highlight-foreground'],
      ])
        for (const section of document.querySelectorAll(`section${selector}`)) {
          const texts = [
            ...section.querySelectorAll('h2, p, s, span, a, button'),
          ].filter(
            (element) =>
              !element.matches('.sr-only') &&
              (element.tagName === 'BUTTON' ||
                [...element.childNodes].some(
                  (node) => node.nodeType === Node.TEXT_NODE,
                )),
          );
          if (texts.length < 4) found.push(`${selector} is empty`);
          const boxes = texts.map((element) => {
            // As wide as its own words, which may run out of its box, but not a reader's hidden ones
            // inside it; as tall as the box, as a name is cut at three lines.
            const { top, bottom, left, right } =
              element.getBoundingClientRect();
            if (element.tagName === 'BUTTON')
              return { top, bottom, left, right };
            const words = [...element.childNodes]
              .filter((node) => node.nodeType === Node.TEXT_NODE)
              .map((node) => {
                const range = document.createRange();
                range.selectNodeContents(node);
                return range.getBoundingClientRect();
              });
            return {
              top,
              bottom,
              left: Math.min(...words.map((word) => word.left)),
              right: Math.max(...words.map((word) => word.right)),
            };
          });
          texts.forEach((element, index) => {
            const text = `${selector} «${element.textContent}»`;
            const strip = element.closest('.text-primary-foreground');
            const { color } = getComputedStyle(element);
            if (color !== token(strip ? 'primary-foreground' : name))
              found.push(`${text} is ${color}`);
            const place = element.closest('li')?.getBoundingClientRect();
            if (
              place &&
              (boxes[index].left < place.left - 1 ||
                boxes[index].right > place.right + 1)
            )
              found.push(`${text} runs out of its product's place`);
            // The strip is painted by the row, as an image; the button on the section has its own.
            let ground: Element = element;
            while (
              getComputedStyle(ground).backgroundColor === 'rgba(0, 0, 0, 0)' &&
              !(strip && getComputedStyle(ground).backgroundImage !== 'none')
            )
              ground = ground.parentElement!;
            if ((ground === section) === Boolean(strip))
              found.push(`${text} stands on a surface of another colour`);
            texts.forEach((other, at) => {
              if (at <= index || element.contains(other)) return;
              const [a, b] = [boxes[index], boxes[at]];
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
              )
                found.push(`${text} covers «${other.textContent}»`);
            });
          });
        }
      // Alone on the page: other specimens are wider than a phone.
      for (const section of document.querySelectorAll('section.border-t'))
        if (!/^Product(Shelf|Showcase)$/.test(section.firstChild!.textContent!))
          section.remove();
      const { scrollWidth } = document.documentElement;
      if (scrollWidth > window.innerWidth)
        found.push(`the page is ${scrollWidth} px wide`);
      return found;
    });
    expect(wrong).toEqual([]);
  });
