import { describe, expect, it } from 'vitest';

import { brands } from '@/db/seed-data';
import {
  bestMatch,
  brandSites,
  inciFrom,
  sitemapLocs,
  otherEdits,
  staleEnglish,
  textChanges,
} from '@/lib/brand-sites';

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

  it("finds someone's unpublished edit, not the script's own draft", () => {
    const live = {
      id: 7,
      price: 1200,
      shortDescription: 'Старий опис.',
      review: 'reviewed',
      _status: 'published',
    };
    const ours = {
      ...live,
      shortDescription: 'Новий опис.',
      actives: [{ name: 'Ніацинамід', role: 'Вирівнює тон.' }],
      review: 'ai',
      _status: 'draft',
    };
    expect(otherEdits(ours, live)).toEqual([]);
    expect(otherEdits({ ...ours, price: 1350 }, live)).toEqual(['price']);
  });
});
