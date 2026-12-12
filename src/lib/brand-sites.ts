import { slugify } from '@/lib/utils';
import type { AiDraft, ProductTexts } from '@/types';

// Each brand's own site, where its product texts come from (the client's list, 2026-12-11), for
// `npm run brand-texts` (src/db/brand-texts.ts). `browser`: Chrome driven by the script, which
// passes Horoshop's JS check by itself. `person`: the developer's own Chrome, as totispharma's
// Cloudflare turns a driven browser away and getting past it is not ours to do
// (adr-20261103-import-from-public-pages). Braderm stays on cosmetika.com.ua.
export type BrandSite = {
  sitemap: string;
  product: RegExp;
  read: 'browser' | 'person';
};

const totispharma: BrandSite = {
  sitemap: 'https://totispharma.com/uk/sitemap.xml',
  product: /^https:\/\/totispharma\.com\/uk\/product\/[^/]+\/$/,
  read: 'person',
};

export const brandSites: Record<string, BrandSite> = {
  'dr-spiller': totispharma,
  'me-line': totispharma,
  'glymed-plus': totispharma,
  innoaesthetics: totispharma,
  dermafirm: {
    sitemap: 'https://dermafirm.com.ua/sitemap.xml',
    product: /^https:\/\/dermafirm\.com\.ua\/[^/]+\/$/,
    read: 'browser',
  },
  mediceuticals: {
    sitemap: 'https://mediceuticals.com.ua/sitemap.xml',
    product: /^https:\/\/mediceuticals\.com\.ua\/[^/]+\/$/,
    read: 'browser',
  },
  institutum: {
    sitemap: 'https://instytutum.ua/sitemap.xml',
    product: /^https:\/\/instytutum\.ua\/uk\/product\/[^/]+\/$/,
    read: 'browser',
  },
  lipss: {
    sitemap: 'https://lipss.care/sitemap.xml',
    product: /^https:\/\/lipss\.care\/products\/[^/?]+$/,
    read: 'browser',
  },
};

// A sitemap's addresses, and whether they are other sitemaps: an index, or, as instytutum's, a list
// of sitemap files.
export function sitemapLocs(xml: string) {
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(([, loc]) =>
    loc.replace(/&amp;/g, '&'),
  );
  const index =
    xml.includes('<sitemapindex') ||
    (locs.length > 0 && locs.every((loc) => /\.xml(\?|$)/.test(loc)));
  return { index, locs };
}

// Words every product of a brand shares, volume units and joining words: none says which product.
const noise = new Set(
  'dr spiller me line meline glymed plus innoaesthetics inno dermafirm institutum instytutum mediceuticals lipss ml mg g z s ta i v na dlia the for with and of'.split(
    ' ',
  ),
);

const words = (text: string) =>
  new Set(
    slugify(text)
      .split('-')
      .filter((word) => word && !noise.has(word)),
  );

// How much a page's address and a product's name are one: the words they share, of the address's
// words and the name's Latin ones together. Our names hold a Ukrainian name and the brand's own, and
// an address one of them, so the Ukrainian words count only when they meet; a Latin word of the
// name the address lacks — Aloe Day Cream against caviar-day-cream — counts against. One shared word
// is too few to pair on. Only a guess: a person reads every pair before anything is written.
export function bestMatch(name: string, urls: string[]) {
  const ours = words(name);
  const latin = words(name.replace(/[\u0400-\u04ff]+/g, ' '));
  let best = { url: '', score: 0, shared: 0 };
  for (const url of urls) {
    const theirs = words(
      new URL(url).pathname.split('/').filter(Boolean).pop() ?? '',
    );
    const shared = [...theirs].filter((word) => ours.has(word)).length;
    const score =
      shared >= 2 ? shared / new Set([...theirs, ...latin]).size : 0;
    if (score > best.score || (score === best.score && shared > best.shared))
      best = { url, score, shared };
  }
  return { url: best.score ? best.url : '', score: best.score };
}

// A page's INCI: the text after a heading «Склад», «Склад INCI», «Компоненти», «Ingredients» or «INCI», on its
// line or the next, taken only when it reads as INCI — five or more comma-separated names, nearly
// all in Latin letters. «Склад: гіалуронова кислота, …» is a list in words and stays out.
export function inciFrom(text: string): string | null {
  const lines = text.split('\n').map((line) => line.trim());
  for (const [i, line] of lines.entries()) {
    const heading =
      /^(?:повний\s+)?(?:склад|компоненти|ingredients|inci)(?:\s*\(?inci\)?)?\s*:?\s*(.*)$/iu.exec(
        line,
      );
    if (!heading) continue;
    const list = (heading[1] || lines.slice(i + 1).find(Boolean) || '').replace(
      /\.$/,
      '',
    );
    const names = list
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const latin = names.filter((name) =>
      /^[A-Za-z0-9][\w ()/.\-'&+*%]*$/.test(name),
    );
    if (names.length >= 5 && latin.length >= names.length * 0.8) return list;
  }
  return null;
}

type Current = ProductTexts & {
  inci?: string | null;
  inciSource?: string | null;
};

const texts = ['shortDescription', 'purpose', 'howToUse', 'warnings'] as const;

// What the brand's page changes in a product: every text the draft has and the product says
// otherwise, the actives when the draft names any, and the INCI when the page has one. A text the
// page says nothing about stays as it is. An active the page names again keeps its row's id, and so
// its English (RULES.md: a localized field inside an array is written with the rows' ids); one it
// no longer names goes, with its English, as a row deleted in the admin does.
export function textChanges(
  current: Current,
  draft: AiDraft,
  inci: string | null,
  url: string,
) {
  const changes: Record<string, unknown> = {};
  for (const field of texts) {
    const value = draft[field].trim();
    if (value && value !== current[field]?.trim()) changes[field] = value;
  }
  const rows = Array.isArray(current.actives) ? current.actives : [];
  const actives = draft.actives
    .filter(({ name }) => name.trim())
    .map(({ name, role }) => ({ name: name.trim(), role: role.trim() }));
  const before = rows.map(({ name, role }) => ({
    name: name ?? '',
    role: role ?? '',
  }));
  if (actives.length && JSON.stringify(actives) !== JSON.stringify(before)) {
    const key = (name?: string | null) => name?.trim().toLowerCase();
    changes.actives = actives.map((active) => {
      const id = rows.find((row) => key(row.name) === key(active.name))?.id;
      return id ? { id, ...active } : active;
    });
  }
  if (inci && inci !== current.inci?.trim()) {
    changes.inci = inci;
    changes.inciSource = url;
  }
  return changes;
}

// What a product's newer draft holds that the storefront does not: someone's unpublished edit, in
// any field and language (read both with locale 'all'), which publishing the script's change from
// that draft would publish too. Key order is not a change: a version and the document may list
// a field's languages differently.
const unchanged = new Set(['_status', 'updatedAt', 'createdAt']);
const stable = (value: unknown) =>
  JSON.stringify(value, (_, field) =>
    field && typeof field === 'object' && !Array.isArray(field)
      ? Object.fromEntries(
          Object.entries(field).sort(([a], [b]) => a.localeCompare(b)),
        )
      : field,
  );
export function otherEdits(latest: object, live: object) {
  const a: Record<string, unknown> = { ...latest };
  const b: Record<string, unknown> = { ...live };
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => !unchanged.has(key) && stable(a[key]) !== stable(b[key]),
  );
}

// totispharma shows a photo through its image proxy, which Cloudflare guards like its pages; the
// address's last part is the original's path in base64url, and the original is a plain file there.
export function originalPhoto(proxied: string) {
  const code = proxied.split('/').pop() ?? '';
  const file = Buffer.from(code, 'base64url')
    .toString()
    .match(/^local:\/\/\/(addition-uploads\/[\w./-]+\.(?:png|jpe?g|webp))$/i);
  return file && !file[1].includes('..')
    ? `https://totispharma.com/${file[1]}`
    : null;
}

// The variant of a page whose photo is our product: each volume has its own address, «…/500-ml/»,
// and its box on the photo says it. A page of one variant is the product whatever it says. A
// product of no volume is the smallest: every Dr.Spiller product that has one sells the smallest,
// the home size (checked 2026-12-12), so when one variant's volume is unknown there is no answer.
export function variantFor<T extends { url: string }>(
  variants: T[],
  volume?: number | null,
  unit?: string | null,
) {
  if (variants.length === 1) return variants[0];
  if (!volume) {
    const sizes = variants.map((variant) =>
      variant.url
        .split('/')
        .filter(Boolean)
        .pop()
        ?.match(/^(\d+(?:[.,]\d+)?)-(ml|g)$/),
    );
    if (sizes.some((size) => !size || size[2] !== sizes[0]?.[2])) return null;
    const amounts = sizes.map((size) => Number(size![1].replace(',', '.')));
    return variants[amounts.indexOf(Math.min(...amounts))];
  }
  if (unit !== 'ml' && unit !== 'g') return null;
  const mark = new RegExp(`(^|-)${volume}-${unit}(-|$)`);
  const fits = variants.filter((variant) =>
    mark.test(variant.url.split('/').filter(Boolean).pop() ?? ''),
  );
  return fits.length === 1 ? fits[0] : null;
}

// The changed fields whose English is now a translation of the Ukrainian they replaced: the person
// who reviews the draft clears them for «Перекласти з української», which fills only empty fields.
export function staleEnglish(
  changes: Record<string, unknown>,
  english: ProductTexts,
) {
  return [...texts, 'actives' as const].filter((field) =>
    field === 'actives'
      ? 'actives' in changes &&
        Array.isArray(english.actives) &&
        english.actives.some(({ name }) => name?.trim())
      : field in changes && english[field]?.trim(),
  );
}

// A new product's category by its name, the first rule that fits; a person reads every one in
// products.csv before anything is created. `null`: not cosmetics (a bag, a brush, engraving).
const categoryRules: [RegExp, string | null][] = [
  [/пакет|пакуванн|гравіюванн|щітк|щіточк|рушник|косметичк|сертифікат/i, null],
  [/шампун|shampoo/i, 'hair-shampoos'],
  [/кондиціонер|conditioner/i, 'hair-conditioners'],
  [/маска для волосся|hair mask|для волосся і шкіри голови/i, 'hair-masks'],
  [/пілінг.*шкіри голови|scalp peel/i, 'hair-scalp-peels'],
  [/шкіри голови|скальп|scalp|росту волосся/i, 'hair-scalp-serums'],
  [/волосся|стайлінг|мус |лосьйон для об|hair/i, 'hair-leave-in'],
  [/губ|lip/i, 'face-lip-care'],
  [/тіла|рук|body|hand/i, 'body-moisturising'],
  [/spf|сонцезахис|sun/i, 'face-spf'],
  [/очей|повік|eye/i, 'face-eye-care'],
  [/пілінг|peel|ексфол/i, 'face-peels'],
  [/пінк|вмиван|очищ|cleans|міцеляр|foam|молочко/i, 'face-cleansing'],
  [
    /тонер|тонік|toner|tonic|лосьйон|lotion|есенц|essence|міст|mist/i,
    'face-toning',
  ],
  [/маск|mask|masque|патч|pads/i, 'face-masks'],
  [
    /сироватк|serum|ампул|ampoule|концентрат|бустер|booster|еліксир/i,
    'face-serums',
  ],
  [/крем|cream|емульс|бальзам|balm/i, 'face-creams'],
];
export function categoryOf(name: string): string | null | undefined {
  return categoryRules.find(([rule]) => rule.test(name))?.[1];
}
