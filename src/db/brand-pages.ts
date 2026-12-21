// What brand-texts and brand-products share: reading a brand's pages, in a driven Chrome or in
// the developer's own, the files they keep, and saving a site's photo.
import { existsSync, readFileSync } from 'node:fs';

import type { Browser } from '@playwright/test';
import type { Payload } from 'payload';
import type { z } from 'zod';

import { otherEdits, sitemapLocs, type BrandSite } from '@/lib/brand-sites';

// The products a script's `only=slug,slug` asks for, or undefined for all of them.
export const onlySlugs = (options: string[]) =>
  options
    .find((option) => option.startsWith('only='))
    ?.slice(5)
    .split(',');

export const isLocalDatabase = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(
    URL.parse(process.env.DATABASE_URL ?? '')?.hostname ?? '',
  );

// Payload puts a photo in Blob only with its token (payload.config); without it a run against
// Production's database would keep the file on this machine and give the store a photo it cannot
// serve (adr-20261028-media-on-vercel-blob). A local database may keep its files on disk.
export function photosReachBlob() {
  if (!process.env.BLOB_READ_WRITE_TOKEN && !isLocalDatabase())
    throw new Error(
      'Немає BLOB_READ_WRITE_TOKEN: фото для цієї бази лягли б на диск цього компʼютера',
    );
}

// A site's photo as a photo of the store for `attach`, which writes the product: when that fails the
// photo goes too, as importOne's do, so a failed product leaves nothing behind. Its name keeps one
// database's file apart from another's in the shared Blob store and says it is the site's, which a
// rerun of brand-texts photos passes over.
export async function withSitePhoto(
  payload: Payload,
  slug: string,
  alt: string,
  data: Buffer,
  attach: (id: number) => Promise<unknown>,
) {
  const media = await payload.create({
    collection: 'media',
    locale: 'uk',
    data: { alt },
    file: {
      data,
      mimetype: 'image/jpeg',
      name: `${slug}-site-${crypto.randomUUID().slice(0, 8)}.jpg`,
      size: data.length,
    },
    context: { disableRevalidate: true },
  });
  try {
    await attach(media.id);
  } catch (error) {
    await payload.delete({
      collection: 'media',
      id: media.id,
      context: { disableRevalidate: true },
    });
    throw error;
  }
}

// A file saved for this very address, or nothing: a fixed pair in matches.csv reads its page again.
// A file is read like any input from outside (RULES.md): a page may come from a download.
export function saved<T extends z.ZodType<{ url: string }>>(
  schema: T,
  file: string,
  url: string,
): z.infer<T> | null {
  if (!existsSync(file)) return null;
  const json = schema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!json.success)
    throw new Error(`${file}: ${json.error.issues[0].message}`);
  return json.data.url === url ? json.data : null;
}

// The page's text as a reader sees it, with the tabs a page hides opened: what is in them —
// how to use, the composition — is what we came for. Runs in the browser, as it is: it may use
// nothing from this module.
export const readPage = () => {
  document
    .querySelectorAll(
      'script, style, noscript, svg, iframe, header, footer, nav',
    )
    .forEach((element) => element.remove());
  document.querySelectorAll<HTMLElement>('body *').forEach((element) => {
    if (getComputedStyle(element).display === 'none')
      element.style.display = 'block';
  });
  return document.body.innerText;
};

// In the developer's own Chrome, on a page of the site: reads the pages a person's check lets it, as
// readPage would, and offers them as one download behind a button: one file, on a click, is what
// Chrome lets a site download without asking. When nothing downloads, Chrome has blocked the site's
// downloads (a page's own downloads did it before): allow them in the site's settings.
export const savePages = (pages: [string, string][]) => `(async () => {
  const read = (html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg, iframe, header, footer, nav, link, meta, img').forEach((element) => element.remove());
    const box = document.createElement('div');
    box.style.cssText = 'position: absolute; left: -99999px; top: 0; width: 1200px';
    box.innerHTML = doc.body.innerHTML;
    document.body.append(box);
    box.querySelectorAll('*').forEach((element) => {
      if (getComputedStyle(element).display === 'none') element.style.display = 'block';
    });
    const text = box.innerText;
    box.remove();
    return text;
  };
  const pages = {};
  for (const [slug, url] of ${JSON.stringify(pages)}) {
    const response = await fetch(url);
    if (response.ok) pages[slug] = { url, text: read(await response.text()) };
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  ${downloadButton('pages', 'brand-texts-pages.json')}
})();
`;

// The button that has the browser download what an in-page script read.
export const downloadButton = (data: string, file: string) => `
  const button = document.createElement('button');
  button.textContent = 'Зберегти сторінок: ' + Object.keys(${data}).length;
  button.style.cssText = 'position: fixed; top: 16px; right: 16px; z-index: 2147483647; padding: 12px 16px';
  button.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(${data})], { type: 'application/json' }));
    link.download = '${file}';
    link.click();
    button.remove();
  };
  document.body.append(button);`;

// As savePages, for each page's variants and the photo each shows: the page's own variant is its
// first offer's address, the others are its links one level down, «…/500-ml/».
export const savePhotos = (pages: [string, string][]) => `(async () => {
  const read = async (url) => {
    const response = await fetch(url);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return response.ok ? new DOMParser().parseFromString(await response.text(), 'text/html') : null;
  };
  const photo = (doc) => doc.querySelector('meta[property="og:image"]')?.content ?? '';
  const photos = {};
  for (const [slug, url] of ${JSON.stringify(pages)}) {
    const doc = await read(url);
    if (!doc) continue;
    const product = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map((script) => { try { return JSON.parse(script.textContent); } catch { return {}; } })
      .find((data) => data['@type'] === 'Product');
    const variants = [{ url: [].concat(product?.offers ?? [])[0]?.url ?? url, image: photo(doc) }];
    const links = [...doc.querySelectorAll('a[href]')]
      .map((link) => new URL(link.getAttribute('href'), url).href)
      .filter((href) => href.startsWith(url) && /^[^/?#]+\\/$/.test(href.slice(url.length)));
    for (const link of new Set(links)) {
      if (link === variants[0].url) continue;
      const page = await read(link);
      if (page) variants.push({ url: link, image: photo(page) });
    }
    photos[slug] = { url, variants };
  }
  ${downloadButton('photos', 'brand-texts-photos.json')}
})();
`;

// The whole page, for its INCI wherever it stands; only what goes to AI is capped.
export const tidy = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');

export async function pageText(browser: Browser, url: string) {
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    // Horoshop's check reloads the page once its cookie is set: wait for the product, not the check.
    await page.waitForFunction(
      () => (document.body?.innerText.length ?? 0) > 1500,
      undefined,
      { timeout: 20_000 },
    );
    return tidy(await page.evaluate(readPage));
  } finally {
    await page.close();
  }
}

// A site's product pages, from its sitemap or the sitemaps it lists.
export async function productUrls(site: BrandSite) {
  const read = async (url: string) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${url}: відповів ${response.status}`);
    return sitemapLocs(await response.text());
  };
  const top = await read(site.sitemap);
  const children = top.index
    ? top.locs.filter((loc) => /product|catalog/.test(loc))
    : [];
  const locs = top.index
    ? (await Promise.all(children.map(read))).flatMap(({ locs }) => locs)
    : top.locs;
  return [...new Set(locs.filter((loc) => site.product.test(loc)))];
}

// totispharma's home care of each brand, and the brand as its pages name it.
const homeCare: Record<string, [string, RegExp]> = {
  'me-line': [
    'https://totispharma.com/uk/catalog/me-line/kosmetika-dlya-domashnego-uhoda/',
    /me ?line/i,
  ],
  'glymed-plus': [
    'https://totispharma.com/uk/catalog/glymed_plus/kosmetika-dlya-domashnego-uhoda/',
    /glymed/i,
  ],
  innoaesthetics: [
    'https://totispharma.com/uk/catalog/innoaesthetics/kosmetika-dlya-domashnego-uhoda/',
    /inno/i,
  ],
};

// In the developer's own Chrome, on a page of totispharma: each brand's home care, page by page,
// and each product's page: its name, text, own variant and that variant's photo.
export const saveProducts = () => `(async () => {
  const read = async (url) => {
    const response = await fetch(url);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return response.ok ? new DOMParser().parseFromString(await response.text(), 'text/html') : null;
  };
  const text = (doc) => {
    doc.querySelectorAll('script, style, noscript, svg, iframe, header, footer, nav, link, meta, img').forEach((element) => element.remove());
    const box = document.createElement('div');
    box.style.cssText = 'position: absolute; left: -99999px; top: 0; width: 1200px';
    box.innerHTML = doc.body.innerHTML;
    document.body.append(box);
    box.querySelectorAll('*').forEach((element) => {
      if (getComputedStyle(element).display === 'none') element.style.display = 'block';
    });
    const result = box.innerText;
    box.remove();
    return result;
  };
  const products = {};
  for (const [brand, [catalog, name]] of Object.entries(${JSON.stringify(
    Object.fromEntries(
      Object.entries(homeCare).map(([brand, [url, rule]]) => [
        brand,
        [url, rule.source],
      ]),
    ),
  )})) {
    const pages = [catalog];
    const links = new Set();
    for (let index = 0; index < pages.length; index++) {
      const doc = await read(pages[index]);
      if (!doc) continue;
      for (const link of doc.querySelectorAll('a[href]')) {
        const href = new URL(link.getAttribute('href'), catalog).href.split('#')[0];
        if (/^https:\\/\\/totispharma\\.com\\/uk\\/product\\/[^/]+\\/$/.test(href)) links.add(href);
        else if (href.startsWith(catalog) && /page/.test(href) && !pages.includes(href)) pages.push(href);
      }
    }
    for (const url of links) {
      const doc = await read(url);
      if (!doc) continue;
      const product = [...doc.querySelectorAll('script[type="application/ld+json"]')]
        .map((script) => { try { return JSON.parse(script.textContent); } catch { return {}; } })
        .find((data) => data['@type'] === 'Product');
      if (!new RegExp(name, 'i').test(product?.brand?.name ?? '')) continue;
      const own = [].concat(product?.offers ?? [])[0]?.url ?? url;
      const photo = doc.querySelector('meta[property="og:image"]')?.content;
      const found = {
        url,
        brand,
        name: doc.querySelector('h1')?.textContent.trim() || product.name,
        photos: photo ? [photo] : [],
        volume: own.split('/').filter(Boolean).pop(),
      };
      const variants = [...new Set([...doc.querySelectorAll('a[href]')]
        .map((link) => new URL(link.getAttribute('href'), url).href.split('#')[0])
        .filter((href) => href.startsWith(url) && /^\\d+(?:[.,]\\d+)?-(?:ml|g)\\/$/.test(href.slice(url.length))))]
        .filter((href) => href !== own && parseFloat(href.slice(url.length).replace(',', '.')) <= 250);
      found.text = text(doc);
      products[url] = found;
      for (const variant of variants) {
        const page = await read(variant);
        const image = page?.querySelector('meta[property="og:image"]')?.content;
        if (image) products[variant] = { ...found, url: variant, photos: [image], volume: variant.slice(url.length, -1) };
      }
    }
  }
  ${downloadButton('products', 'brand-products-pages.json')}
})();
`;

// Someone's unpublished edits of a product on the storefront, in every language: publishing the
// script's change from its latest version would publish them too (otherEdits).
export async function unpublishedEdits(payload: Payload, slug: string) {
  const read = async (draft: boolean) =>
    (
      await payload.find({
        collection: 'products',
        where: draft
          ? { slug: { equals: slug } }
          : { slug: { equals: slug }, _status: { equals: 'published' } },
        draft,
        locale: 'all',
        limit: 1,
        depth: 0,
      })
    ).docs[0];
  const [latest, live] = await Promise.all([read(true), read(false)]);
  return latest && live ? otherEdits(latest, live) : [];
}
