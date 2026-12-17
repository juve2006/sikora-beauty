import { describe, expect, it } from 'vitest';

import { Brands } from '@/collections/brands';
import { parentError } from '@/collections/categories';
import type { Product } from '@/payload-types';
import {
  formatDateTime,
  formatHryvnias,
  offerPrice,
  parseHryvnias,
  slugify,
} from '@/lib/utils';
import { brandName, jsonLdScript, productJsonLd } from '@/lib/product-page';
import { productRules } from '@/lib/validators';
import { slugField } from '@/collections/slug-field';
import { stillEmpty, toTranslate } from '@/lib/translate';

describe('dates', () => {
  it('writes a moment as 03.11.2026 20:50, at Kyiv’s time in winter and in summer', () => {
    expect(formatDateTime('2026-11-03T18:50:00.000Z')).toBe('03.11.2026 20:50');
    expect(formatDateTime('2026-07-01T21:05:00.000Z')).toBe('02.07.2026 00:05');
  });
});

describe('prices', () => {
  it('reads hryvnias as integer kopiyky', () => {
    expect(parseHryvnias('1245')).toBe(124500);
    expect(parseHryvnias('1 245,5')).toBe(124550);
    expect(parseHryvnias('1245.05')).toBe(124505);
    expect(parseHryvnias('0,99')).toBe(99);
  });

  it('refuses what is not a price', () => {
    for (const input of ['', '12,345', '-5', '12a', '1,2,3'])
      expect(parseHryvnias(input)).toBeNull();
  });

  it('writes kopiyky back as hryvnias', () => {
    expect(formatHryvnias(124500)).toBe('1245');
    expect(formatHryvnias(124505)).toBe('1245,05');
    expect(formatHryvnias(99)).toBe('0,99');
  });

  it('writes the schema.org price with a dot and two decimals', () => {
    expect(offerPrice(124550)).toBe('1245.50');
    expect(offerPrice(124500)).toBe('1245.00');
    expect(offerPrice(5)).toBe('0.05');
  });
});

describe('product JSON-LD', () => {
  const product = {
    name: 'Сироватка',
    shortDescription: 'Для зневодненої шкіри',
    brand: { id: 1, name: 'Dr.Spiller' },
    images: [
      {
        id: 2,
        alt: 'Флакон',
        filename: 'a.jpg',
        url: 'https://store.public.blob.vercel-storage.com/a.jpg',
      },
      3,
      { id: 4, alt: 'Банка', filename: 'b.jpg', url: '/api/media/file/b.jpg' },
    ],
    price: 124550,
    availability: 'made_to_order',
  } as unknown as Product;
  const url = new URL('https://sikora.example/en/product/syrovatka');

  it('carries the price, the currency and the availability shoppers see', () => {
    const ld = productJsonLd(product, url);
    expect(ld.url).toBe('https://sikora.example/en/product/syrovatka');
    expect(ld.brand).toEqual({ '@type': 'Brand', name: 'Dr.Spiller' });
    // With the store's mark, as the page shows them (src/lib/watermark.ts).
    expect(ld.image).toEqual([
      'https://sikora.example/api/photo/v2/2/a.jpg',
      'https://sikora.example/api/photo/v2/4/b.jpg',
    ]);
    expect(ld.offers).toEqual({
      '@type': 'Offer',
      price: '1245.50',
      priceCurrency: 'UAH',
      availability: 'https://schema.org/MadeToOrder',
    });
  });

  it('offers a product on discount at its discount', () => {
    expect(
      productJsonLd({ ...product, salePrice: 99900 }, url).offers.price,
    ).toBe('999.00');
  });

  it('survives a deleted brand', () => {
    expect(brandName(null)).toBeNull();
    expect(brandName(1)).toBeNull();
    expect(brandName(product.brand)).toBe('Dr.Spiller');
    expect(
      productJsonLd({ ...product, brand: null } as unknown as Product, url)
        .brand,
    ).toBeUndefined();
  });

  it('cannot close its script tag', () => {
    const script = jsonLdScript(
      productJsonLd(
        { ...product, name: '</script><script>alert(1)</script>' },
        url,
      ),
    );
    expect(script).not.toContain('<');
    expect(JSON.parse(script).name).toBe('</script><script>alert(1)</script>');
  });
});

describe('slugify', () => {
  it('transliterates Ukrainian by the national rules', () => {
    expect(slugify('Гель для вмивання')).toBe('hel-dlia-vmyvannia');
    expect(slugify('Ярина')).toBe('yaryna');
    expect(slugify("М'ята і їжак")).toBe('miata-i-yizhak');
    expect(slugify('Згарище')).toBe('zgharyshche');
  });

  it('keeps Latin names and drops the rest', () => {
    expect(slugify('Dr.Spiller Aloe Vera 50 ml')).toBe(
      'dr-spiller-aloe-vera-50-ml',
    );
    expect(slugify('  Glymed+  ')).toBe('glymed');
  });
});

describe('slugField', () => {
  const [hook] = slugField('name').hooks?.beforeValidate ?? [];
  const slug = (value: unknown, name = 'Гель') =>
    hook({ value, siblingData: { name } } as unknown as Parameters<
      typeof hook
    >[0]);

  it('makes a typed slug as safe for a URL as a generated one', () => {
    expect(slug('Dr.Spiller')).toBe('dr-spiller');
    expect(slug('face-serums')).toBe('face-serums');
    expect(slug('')).toBe('hel');
    expect(slug(undefined, '')).toBeUndefined();
  });

  it('takes the name when a typed slug has nothing to transliterate', () => {
    expect(slug(' ')).toBe('hel');
    expect(slug('!!!')).toBe('hel');
    expect(slug('—', '')).toBeUndefined();
  });
});

describe('productRules', () => {
  const product = { price: 124500, availability: 'in_stock' as const };

  it('accepts a product in stock', () => {
    expect(productRules.safeParse(product).success).toBe(true);
  });

  it('takes prices only as whole kopiyky', () => {
    expect(productRules.safeParse({ ...product, price: 1245.5 }).success).toBe(
      false,
    );
    expect(productRules.safeParse({ ...product, price: -1 }).success).toBe(
      false,
    );
  });

  it('asks for days when made to order', () => {
    const made = { ...product, availability: 'made_to_order' as const };
    expect(productRules.safeParse(made).success).toBe(false);
    expect(
      productRules.safeParse({ ...made, madeToOrderDays: 14 }).success,
    ).toBe(true);
  });

  it('never takes INCI without its source', () => {
    expect(
      productRules.safeParse({ ...product, inci: 'Aqua, Glycerin' }).success,
    ).toBe(false);
    expect(
      productRules.safeParse({
        ...product,
        inci: 'Aqua, Glycerin',
        inciSource: 'packaging',
      }).success,
    ).toBe(true);
  });
});

describe('parentError', () => {
  const zone = { id: 1, parent: null };
  const category = { id: 2, parent: 1 };

  it('lets a record be a zone, or a category under a zone', () => {
    expect(parentError(null, 5, 0)).toBeNull();
    expect(parentError(zone, 5, 0)).toBeNull();
  });

  it('keeps the tree two levels deep', () => {
    expect(parentError(category, 5, 0)).toBe('Вибрати можна лише зону');
    expect(parentError(zone, 1, 0)).toBe('Вибрати можна лише зону');
    expect(parentError(zone, 5, 2)).toBe(
      'Зона з категоріями не може стати категорією',
    );
  });
});

describe('deleting a brand', () => {
  const [guard] = Brands.hooks?.beforeDelete ?? [];
  const remove = (products: number, drafts: number) => {
    const payload = {
      count: async () => ({ totalDocs: products }),
      countVersions: async () => ({ totalDocs: drafts }),
    };
    return guard({ id: 1, req: { payload } } as unknown as Parameters<
      typeof guard
    >[0]);
  };

  it("refuses while a product or a product's current draft names it", async () => {
    await expect(remove(2, 0)).rejects.toThrow(
      'Спершу перенесіть або видаліть товари цього бренду',
    );
    await expect(remove(0, 1)).rejects.toThrow(
      'Спершу перенесіть або видаліть товари цього бренду',
    );
  });

  it('deletes a brand no product names', async () => {
    await expect(remove(0, 0)).resolves.toBeUndefined();
  });
});

describe('toTranslate', () => {
  const uk = {
    name: 'Сироватка',
    shortDescription: 'Зволожує',
    purpose: '  ',
    actives: [
      { id: 'a', name: 'Гіалуронова кислота', role: 'Утримує вологу' },
      { id: 'b', name: 'Ніацинамід', role: null },
    ],
  };

  it('fills only empty texts whose Ukrainian text exists', () => {
    const en = {
      name: 'Serum',
      shortDescription: '',
      purpose: null,
      actives: [{ id: 'a', name: 'Hyaluronic acid' }],
    };
    expect(toTranslate(uk, en)).toEqual([
      { path: 'shortDescription', text: 'Зволожує' },
      { path: 'actives.0.role', text: 'Утримує вологу' },
    ]);
  });

  it('matches actives rows by id, not by position', () => {
    const en = {
      name: 'Serum',
      shortDescription: 'Hydrates',
      actives: [{ id: 'b' }, { id: 'new' }],
    };
    expect(toTranslate(uk, en)).toEqual([
      { path: 'actives.0.name', text: 'Ніацинамід' },
    ]);
  });

  it('reads a form without actives rows, where the array is its row count', () => {
    expect(
      toTranslate({ name: 'Крем', actives: [] }, { name: '', actives: 0 }),
    ).toEqual([{ path: 'name', text: 'Крем' }]);
  });

  it('keeps what was typed and skips a moved row while the translation ran', () => {
    const en = {
      name: '',
      shortDescription: '',
      actives: [{ id: 'a' }, { id: 'b' }],
    };
    const jobs = toTranslate(uk, en);
    const typed = {
      ...en,
      shortDescription: 'Hydrates',
      actives: [{ id: 'b' }, { id: 'a' }],
    };
    expect(stillEmpty(jobs, uk, typed).map(({ path }) => path)).toEqual([
      'name',
    ]);
  });
});
