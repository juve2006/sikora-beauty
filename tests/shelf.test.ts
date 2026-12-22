import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getBlockProducts } from '@/lib/actions/page.actions';
import { brandsInTurn, packWidth } from '@/lib/shelf';
import type { BlockOf } from '@/types';

// What a products block shows, by its look and by where its products come from.

vi.mock('server-only', () => ({}));
vi.mock('@payload-config', () => ({ default: {} }));

const payload = { find: vi.fn() };
vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => payload,
}));

type Row = {
  id: number;
  brand: string;
  day: string;
  availability?: string;
  cutout?: number;
};

const product = ({ id, brand, day, availability, cutout }: Row) => ({
  id,
  name: `Товар ${id}`,
  slug: `product-${id}`,
  price: 100000,
  availability: availability ?? 'in_stock',
  createdAt: `2026-12-${day}T00:00:00.000Z`,
  brand: { name: brand, slug: brand },
  categories: [2],
  images: [
    {
      id: id * 10,
      alt: `Товар ${id}`,
      url: `/api/media/file/${id}.webp`,
      filename: `${id}.webp`,
      cutout: cutout ?? null,
    },
  ],
});

// The oldest first, as the database may give them.
const rows: Row[] = [
  { id: 1, brand: 'b', day: '01', cutout: 91 },
  { id: 2, brand: 'a', day: '10', cutout: 92 },
  { id: 3, brand: 'a', day: '11', availability: 'out_of_stock' },
  { id: 4, brand: 'a', day: '12', cutout: 94 },
  { id: 5, brand: 'c', day: '05', availability: 'made_to_order' },
  { id: 6, brand: 'a', day: '13' },
];

const zone = { id: 1, title: 'Обличчя', slug: 'face', parent: null };
const serums = { id: 2, title: 'Сироватки', slug: 'face-serums', parent: zone };
const creams = { id: 3, title: 'Креми', slug: 'face-creams', parent: zone };

const file = (id: number, size: object = { width: 300, height: 900 }) => ({
  id,
  url: `/api/media/file/cutout-${id}.webp`,
  ...size,
});

let products = rows;
let media = [file(91), file(92), file(94)];

beforeEach(() => {
  products = rows;
  media = [file(91), file(92), file(94)];
  payload.find.mockReset();
  payload.find.mockImplementation(async ({ collection, where }) => {
    if (collection === 'products') return { docs: products.map(product) };
    if (collection === 'media')
      return { docs: media.filter(({ id }) => where.id.in.includes(id)) };
    if (where.parent) return { docs: [serums, creams] };
    return {
      docs: [zone, serums].filter(({ slug }) => slug === where.slug.equals),
    };
  });
});

const block = (data: object) =>
  ({
    blockType: 'products',
    title: 'Товари',
    look: 'cards',
    collection: 'new',
    limit: 4,
    ...data,
  }) as BlockOf<'products'>;
const show = (data: object) => getBlockProducts(block(data), 'uk');
const ids = (shown: Awaited<ReturnType<typeof show>>) =>
  shown?.products.map(({ id }) => id);
const asked = (collection: string) =>
  payload.find.mock.calls
    .map(([query]) => query)
    .filter((query) => query.collection === collection);

describe('a block of cards', () => {
  it.each([
    ['new', 'isNew'],
    ['bestsellers', 'isBestseller'],
    ['sets', 'isSet'],
    ['minis', 'isMini'],
  ])('shows %s as before the looks', async (collection, flag) => {
    const shown = await show({ collection });
    // The newest first, whatever their availability, and no cut-out is read.
    expect(ids(shown)).toEqual([6, 4, 3, 2]);
    expect(shown).toMatchObject({
      href: `/collection/${collection}`,
      count: 6,
    });
    expect(asked('products')[0].where).toEqual({ [flag]: { equals: true } });
    expect(asked('media')).toEqual([]);
  });

  it('keeps the newest first in a category too', async () => {
    const shown = await show({ collection: 'category', category: serums });
    expect(ids(shown)).toEqual([6, 4, 3, 2]);
    expect(shown?.href).toBe('/catalog/face-serums');
  });
});

describe.each(['shelf', 'showcase'])('a %s', (look) => {
  it('shows only what is in stock, and counts what its page lists', async () => {
    const shown = await show({ look, limit: 12 });
    expect(ids(shown)).toEqual([6, 4, 2, 1]);
    expect(shown?.count).toBe(6);
  });

  it('takes the brands of a category in turn, the newest of each', async () => {
    const category = { look, collection: 'category', category: serums };
    expect(ids(await show(category))).toEqual([6, 1, 4, 2]);
    expect(asked('products')[0].where).toEqual({ categories: { in: [2] } });
  });

  it("shows a zone by its categories, where the zone's products are", async () => {
    const shown = await show({ look, collection: 'category', category: zone });
    expect(shown?.href).toBe('/catalog/face');
    expect(asked('products')[0].where).toEqual({ categories: { in: [2, 3] } });
  });

  it('shows a brand, the newest first', async () => {
    const brand = { id: 7, name: 'Lipss', slug: 'lipss' };
    const shown = await show({ look, collection: 'brand', brand });
    expect(ids(shown)).toEqual([6, 4, 2, 1]);
    expect(shown?.href).toBe('/brand/lipss');
    expect(asked('products')[0].where).toEqual({ brand: { equals: 7 } });
  });

  it('gives a pack its cut-out, and none where there is none to show', async () => {
    // 91 was deleted, 92 has no size to stand by; product 6 never had one.
    media = [file(92, { width: null, height: null }), file(94)];
    const shown = await show({ look });
    expect(shown?.products.map(({ id, cutout }) => [id, cutout])).toEqual([
      [6, undefined],
      [4, { url: '/api/media/file/cutout-94.webp', width: 300, height: 900 }],
      [2, undefined],
      [1, undefined],
    ]);
    // Only of the products shown, as an anonymous shopper may see them.
    expect(asked('media')[0].where).toEqual({ id: { in: [94, 92, 91] } });
    for (const [query] of payload.find.mock.calls)
      expect(query).toMatchObject({ overrideAccess: false });
  });

  it('is hidden with nothing in stock', async () => {
    products = rows.filter(({ availability }) => availability);
    expect(await show({ look })).toBeNull();
  });
});

describe.each(['cards', 'shelf', 'showcase'])('%s of a source', (look) => {
  it.each([
    ['a deleted category', { collection: 'category', category: null }],
    [
      'a category without an address',
      { collection: 'category', category: { ...serums, slug: null } },
    ],
    [
      'a category gone since the page was read',
      { collection: 'category', category: { ...serums, slug: 'gone' } },
    ],
    ['a deleted brand', { collection: 'brand', brand: null }],
    [
      'a brand without an address',
      { collection: 'brand', brand: { id: 7, name: 'Lipss', slug: null } },
    ],
  ])('are hidden for %s', async (_, source) => {
    expect(await show({ look, ...source })).toBeNull();
    expect(asked('products')).toEqual([]);
  });
});

describe('brandsInTurn', () => {
  it('keeps every product, and the order within a brand', () => {
    const list = ['a', 'a', 'a', 'b', 'c', 'b'].map((brand, id) => ({
      id,
      terms: { brand: [brand] },
    }));
    expect(brandsInTurn(list).map(({ id }) => id)).toEqual([0, 3, 4, 1, 5, 2]);
    expect(brandsInTurn([])).toEqual([]);
  });

  // A brand deleted under its products leaves them with none.
  it('takes products without a brand as one more brand', () => {
    const list = [[], [], ['a']].map((brand, id) => ({ id, terms: { brand } }));
    expect(brandsInTurn(list).map(({ id }) => id)).toEqual([0, 2, 1]);
  });
});

describe('packWidth', () => {
  const height = (width: number, tall: number) =>
    (packWidth({ width, height: tall }) * tall) / width;

  it('never makes a pack taller than its shelf', () => {
    for (const [width, tall] of [
      [100, 1000],
      [327, 1084],
      [900, 900],
      [1400, 700],
    ])
      expect(height(width, tall)).toBeLessThanOrEqual(1);
    expect(height(100, 1000)).toBe(1);
  });

  it('gives a jar and a bottle about the same area, so neither looks huge', () => {
    const area = (width: number, tall: number) =>
      packWidth({ width, height: tall }) * height(width, tall);
    expect(area(1400, 1000)).toBeCloseTo(area(500, 1000));
    expect(height(1400, 1000)).toBeLessThan(0.6);
    expect(height(500, 1000)).toBeGreaterThan(0.7);
  });
});
