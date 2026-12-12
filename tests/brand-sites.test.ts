import { describe, expect, it, vi } from 'vitest';

import {
  photosReachBlob,
  savePages,
  savePhotos,
  saveProducts,
} from '@/db/brand-pages';
import { brands } from '@/db/seed-data';
import {
  bestMatch,
  brandSites,
  categoryOf,
  inciFrom,
  originalPhoto,
  sitemapLocs,
  otherEdits,
  staleEnglish,
  textChanges,
  variantFor,
} from '@/lib/brand-sites';
import { brandProductRow } from '@/lib/validators';

describe('brand sites', () => {
  it('names a site for every brand but Braderm, and only totispharma for a person', () => {
    expect(
      brands.map(({ slug }) => slug).filter((slug) => !brandSites[slug]),
    ).toEqual(['braderm']);
    const person = Object.entries(brandSites)
      .filter(([, site]) => site.read === 'person')
      .map(([slug]) => slug);
    expect(person).toEqual([
      'dr-spiller',
      'me-line',
      'glymed-plus',
      'innoaesthetics',
    ]);
  });

  it('reads a sitemap and an index of sitemaps', () => {
    expect(
      sitemapLocs(
        '<urlset><url><loc>https://lipss.care/products/a?x=1&amp;y=2</loc></url></urlset>',
      ),
    ).toEqual({
      index: false,
      locs: ['https://lipss.care/products/a?x=1&y=2'],
    });
    expect(
      sitemapLocs(
        '<sitemapindex><sitemap><loc> https://a.ua/s.xml </loc></sitemap></sitemapindex>',
      ),
    ).toEqual({ index: true, locs: ['https://a.ua/s.xml'] });
    // instytutum's: a urlset of sitemap files.
    expect(
      sitemapLocs(
        '<urlset><url><loc>https://instytutum.ua/sitemaps/sitemap_product_uk.xml</loc></url></urlset>',
      ).index,
    ).toBe(true);
  });

  it('keeps only product pages of a site', () => {
    expect(
      brandSites.institutum.product.test(
        'https://instytutum.ua/uk/product/resurfacing-glow-toner-next-gen/',
      ),
    ).toBe(true);
    expect(
      brandSites['dr-spiller'].product.test(
        'https://totispharma.com/product/03-me-line-restore/',
      ),
    ).toBe(false);
  });
});

describe('pairing a product with its page', () => {
  const urls = [
    'https://dermafirm.com.ua/krem-buster-z-pdrn-peptology-boosting-cream-pdrn-50-ml/',
    'https://dermafirm.com.ua/syvorotka-z-pdrn-peptology-serum-30-ml/',
    'https://dermafirm.com.ua/kremy/',
  ];

  it('takes the page whose address is most made of its name, the volume included', () => {
    // krem, buster are not in the name: 5 of the address's 7 words are.
    expect(
      bestMatch('Dermafirm Peptology Boosting Cream PDRN 50 мл', urls),
    ).toEqual({ url: urls[0], score: 5 / 7 });
  });

  it('pairs a Ukrainian and English name with an English address', () => {
    expect(
      bestMatch('Dr. Spiller Тонік з екстрактом огірка – Cucumber Toner', [
        'https://totispharma.com/uk/product/cucumber-toner/',
        'https://totispharma.com/uk/product/toner-dlia-zhirnoi-kozhi/',
      ]),
    ).toEqual({
      url: 'https://totispharma.com/uk/product/cucumber-toner/',
      score: 1,
    });
  });

  it('counts a Latin word of the name the address lacks against it', () => {
    const pages = [
      'https://totispharma.com/uk/product/azulen-cream/',
      'https://totispharma.com/uk/product/azulen-cream-pack/',
      'https://totispharma.com/uk/product/caviar-day-cream/',
    ];
    expect(
      bestMatch('Заспокійлива крем-маска Dr. Spiller Azulen Cream Pack', pages)
        .url,
    ).toBe(pages[1]);
    expect(
      bestMatch('Денний крем з алое Dr. Spiller Aloe Day Cream', pages),
    ).toEqual({ url: pages[2], score: 0.5 });
  });

  it('pairs on no single word: a category page is not a product', () => {
    expect(bestMatch('Крем Dermafirm', urls)).toEqual({ url: '', score: 0 });
  });

  it('ignores the brand: a name of brand words alone pairs with nothing', () => {
    expect(bestMatch('Dermafirm', urls)).toEqual({ url: '', score: 0 });
  });
});

describe('INCI from a page', () => {
  const inci =
    'Aqua, Glycerin, Niacinamide, Sodium Hyaluronate, Panthenol, Phenoxyethanol';

  it('takes the list under its heading, or after it on the line', () => {
    expect(inciFrom(`Опис\nКрем.\n\nСклад\n\n${inci}.\n\nВідгуки`)).toBe(inci);
    expect(inciFrom(`Склад (INCI): ${inci}`)).toBe(inci);
    expect(inciFrom(`Ingredients: ${inci}`)).toBe(inci);
    // mediceuticals' table of properties.
    expect(inciFrom(`pH\t5.7\nСклад INCI\t${inci}`)).toBe(inci);
  });

  it('passes over a tab bar and a list in words', () => {
    expect(
      inciFrom(
        `Опис\nЗастосування\nКомпоненти\nВідгуки\n\nСклад: гіалуронова кислота, пантенол, ніацинамід, гліцерин, вода`,
      ),
    ).toBeNull();
    expect(inciFrom('Склад: Aqua, Glycerin')).toBeNull();
  });
});

describe('what a page changes', () => {
  const draft = {
    shortDescription: 'Новий опис.',
    purpose: '',
    actives: [{ name: 'Ніацинамід', role: 'Вирівнює тон.' }],
    howToUse: 'Як і було.',
    warnings: '',
  };
  const url = 'https://dermafirm.com.ua/krem/';

  it('replaces what the page says otherwise and keeps what it says nothing about', () => {
    expect(
      textChanges(
        {
          shortDescription: 'Старий опис.',
          purpose: 'Призначення від косметолога.',
          howToUse: 'Як і було.',
          actives: [],
          inci: 'Aqua',
        },
        draft,
        'Aqua, Glycerin, Niacinamide, Panthenol, Phenoxyethanol',
        url,
      ),
    ).toEqual({
      shortDescription: 'Новий опис.',
      actives: [{ name: 'Ніацинамід', role: 'Вирівнює тон.' }],
      inci: 'Aqua, Glycerin, Niacinamide, Panthenol, Phenoxyethanol',
      inciSource: url,
    });
  });

  it('keeps the id of an active the page names again, so its English stays', () => {
    const changes = textChanges(
      {
        actives: [
          { id: 'a', name: 'ніацинамід', role: 'Старе.' },
          { id: 'b', name: 'Пантенол', role: 'Заспокоює.' },
        ],
      },
      {
        ...draft,
        actives: [
          { name: 'Ніацинамід', role: 'Вирівнює тон.' },
          { name: 'Цинк', role: 'Матує.' },
        ],
      },
      null,
      url,
    );
    expect(changes.actives).toEqual([
      { id: 'a', name: 'Ніацинамід', role: 'Вирівнює тон.' },
      { name: 'Цинк', role: 'Матує.' },
    ]);
  });

  it('names the changed fields whose English is a translation of the old text', () => {
    const changes = {
      shortDescription: 'Новий.',
      howToUse: 'Новий.',
      actives: [],
    };
    expect(
      staleEnglish(changes, {
        shortDescription: 'Old.',
        howToUse: '',
        purpose: 'Unchanged.',
        actives: [{ name: 'Niacinamide' }],
      }),
    ).toEqual(['shortDescription', 'actives']);
    expect(staleEnglish(changes, {})).toEqual([]);
  });

  it('changes nothing when the product already says it', () => {
    expect(
      textChanges(
        {
          shortDescription: 'Новий опис.',
          howToUse: 'Як і було.',
          actives: [{ id: 'x', name: 'Ніацинамід', role: 'Вирівнює тон.' }],
        },
        draft,
        null,
        url,
      ),
    ).toEqual({});
  });

  it("finds someone's unpublished edit in any field and language", () => {
    const live = {
      id: 7,
      price: 1200,
      shortDescription: { uk: 'Опис.', en: 'A description.' },
      review: 'reviewed',
      _status: 'published',
      updatedAt: '2026-12-11',
    };
    const latest = {
      ...live,
      shortDescription: { en: 'A description.', uk: 'Опис.' },
      _status: 'draft',
      updatedAt: '2026-12-12',
    };
    expect(otherEdits(latest, live)).toEqual([]);
    expect(otherEdits({ ...latest, price: 1350 }, live)).toEqual(['price']);
    expect(
      otherEdits(
        {
          ...latest,
          shortDescription: { uk: 'Опис.', en: 'A translation.' },
          review: 'ai',
        },
        live,
      ),
    ).toEqual(['shortDescription', 'review']);
  });
});

describe("a product's photo on totispharma", () => {
  const proxied = (file: string) =>
    `https://img.totispharma.com/sig/resize:fill-down:600:315/dpr:2/${Buffer.from(`local:///addition-uploads/store/productvariant/${file}`).toString('base64url')}`;

  it('reads the original behind the image proxy, and nothing off the site', () => {
    expect(
      originalPhoto(proxied('2020/09/24/anti-couperose-cream_qqj6zXZ.jpg')),
    ).toBe(
      'https://totispharma.com/addition-uploads/store/productvariant/2020/09/24/anti-couperose-cream_qqj6zXZ.jpg',
    );
    expect(originalPhoto(proxied('../../x.jpg'))).toBeNull();
    const elsewhere = Buffer.from('https://example.com/a.jpg').toString(
      'base64url',
    );
    expect(
      originalPhoto(`https://img.totispharma.com/sig/${elsewhere}`),
    ).toBeNull();
  });

  it("takes the variant of the product's volume, or the page's only one", () => {
    const page = 'https://totispharma.com/uk/product/herbal-cleansing-gel/';
    const variants = [200, 500, 1000].map((volume) => ({
      url: `${page}${volume}-ml/`,
    }));
    expect(variantFor(variants, 500, 'ml')).toBe(variants[1]);
    expect(variantFor(variants, 50, 'ml')).toBeNull();
    expect(variantFor(variants, 500, 'g')).toBeNull();
    expect(variantFor([{ url: page }], 50, 'ml')).toEqual({ url: page });
  });

  it('takes the smallest volume for a product of none, only when every volume is known', () => {
    const page = 'https://totispharma.com/uk/product/care-repair-cream/';
    const variants = ['200-ml', '50-ml', '1000-ml'].map((size) => ({
      url: `${page}${size}/`,
    }));
    expect(variantFor(variants, null, null)).toBe(variants[1]);
    expect(variantFor([{ url: page }, ...variants], null, null)).toBeNull();
    expect(
      variantFor([variants[0], { url: `${page}50-g/` }], null, null),
    ).toBeNull();
    expect(
      variantFor(
        [{ url: `${page}7-x-2-ml/` }, { url: `${page}1-x-2-ml/` }],
        null,
        null,
      ),
    ).toBeNull();
  });
});

describe("a new product's category", () => {
  it('reads it off the name, hair and lips before face, and leaves out what is not cosmetics', () => {
    expect(
      categoryOf(
        'Шампунь для жирної шкіри голови та волосся Mediceuticals Solv-X, 250 мл',
      ),
    ).toBe('hair-shampoos');
    expect(
      categoryOf(
        'Стимулююча сироватка Cellagen для росту волосся та здоров’я шкіри голови у жінок',
      ),
    ).toBe('hair-scalp-serums');
    expect(categoryOf('LIPSS COMFORT&PROTECT BALM')).toBe('face-lip-care');
    expect(
      categoryOf(
        'Відновлюючий крем-репарант з екзосомами - Soothing Repair Cream R4 50 ml',
      ),
    ).toBe('face-creams');
    expect(categoryOf('Age Reviving Lifting Eye Cream')).toBe('face-eye-care');
    expect(categoryOf('Hydrating Masque with Enzymes')).toBe('face-masks');
    expect(categoryOf('Паперовий фірмовий пакет DERMAFIRM')).toBeNull();
    expect(categoryOf('02 MOUSSE + KYIV CAKE')).toBeUndefined();
  });
});

describe('the scripts the developer runs in a tab', () => {
  // They are template literals: a lost backslash breaks a regular expression only in the browser.
  it('are JavaScript the browser can parse', () => {
    const pages: [string, string][] = [
      ['a-product', 'https://totispharma.com/uk/product/a-product/'],
    ];
    for (const script of [savePages(pages), savePhotos(pages), saveProducts()])
      expect(() => new Function(script)).not.toThrow();
  });
});

describe('a row of products.csv, corrected by hand', () => {
  const row = {
    slug: 'kyiv-cake-lipper',
    brand: 'lipss',
    name: 'Kyiv Cake Lipper',
    volume: '50',
    unit: 'ml',
    price: '1 250,50',
    category: 'face-lip-care',
    set: '',
    url: 'https://lipss.care/products/kyiv-cake-lipper',
  };

  it('turns the price into kopiyky and an empty cell into nothing', () => {
    expect(brandProductRow.parse(row)).toMatchObject({
      price: 125050,
      volume: 50,
    });
    expect(
      brandProductRow.parse({ ...row, price: '', volume: '' }),
    ).toMatchObject({ price: undefined, volume: undefined });
  });

  it('stops a cell that is not what its column holds', () => {
    for (const cell of [
      { price: 'дорого' },
      { volume: 'п’ятдесят' },
      { unit: 'мл' },
      { set: 'yes' },
      { url: 'lipss.care' },
      { slug: 'Kyiv Cake' },
    ])
      expect(brandProductRow.safeParse({ ...row, ...cell }).success).toBe(
        false,
      );
  });
});

describe("a script's photos", () => {
  it('go to another database only through Blob', () => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', '');
    vi.stubEnv('DATABASE_URL', 'postgresql://user:secret@ep-x.neon.tech/db');
    expect(photosReachBlob).toThrow(/BLOB_READ_WRITE_TOKEN/);
    vi.stubEnv('DATABASE_URL', 'postgresql://user:secret@localhost:5432/db');
    expect(photosReachBlob).not.toThrow();
    vi.stubEnv('DATABASE_URL', 'postgresql://user:secret@ep-x.neon.tech/db');
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'vercel_blob_rw_test');
    expect(photosReachBlob).not.toThrow();
    vi.unstubAllEnvs();
  });
});
