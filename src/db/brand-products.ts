// npm run brand-products -- find | list | create [write] [only=slug,slug] — the six brands the shop
// did not sell, from their own sites (src/lib/brand-sites.ts; task brand-site-descriptions, the
// developer's decisions of 2026-12-12). A person reads what each step made before the next:
//   find   reads the products into found/: Lipss from its shop's products.json, Dermafirm and
//          Mediceuticals in a driven Chrome, a page every 2 s, and the home care of Me line, Glymed+
//          and Innoaesthetics in the developer's own Chrome, as brand-texts `read`: `save-products.js`
//          in a tab of totispharma, then brand-products-pages.json from ~/Downloads. There each volume
//          up to 250 ml is a product of its own, with its own photo; 473 and 500 ml are salon sizes
//          (the developer's decision, 2026-12-12). Horoshop's pages: the volume they open with.
//   list   writes products.csv, never over one that exists: fix `category`, drop a row not to sell.
//   create prints what would be created; with `write` each row is a draft «Чернетка AI — перевірте»
//          with the site's photo and regular price (totispharma shows none: the owner's «Ціни»).
//          Its texts are drafts/<slug>.json, written from the page by «Заповнити з AI»'s model, as
//          brand-texts' are; its INCI only ever copied. A slug that exists is passed over; created.csv
//          names what was created, to take it back.
// The files are in .ai/runtime/brand-products/ (gitignored); the database is DATABASE_URL's.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { chromium, type Browser } from '@playwright/test';
import { getPayload } from 'payload';
import sharp from 'sharp';
import type { z } from 'zod';

import { aiFailure, draftTexts } from '@/lib/ai-draft-call';
import {
  brandSites,
  categoryOf,
  inciFrom,
  originalPhoto,
  textChanges,
} from '@/lib/brand-sites';
import { volumeOf } from '@/lib/cosmetika';
import { parseCsv } from '@/lib/prices';
import { slugify } from '@/lib/utils';
import {
  aiDraftRequest,
  brandDraft,
  brandProductRow,
  foundProduct,
  foundProducts,
  shopifyProducts,
} from '@/lib/validators';
import config from '@/payload.config';
import { brands } from './seed-data';

import {
  pageText,
  photosReachBlob,
  productUrls,
  readPage,
  saved,
  saveProducts,
  tidy,
  withSitePhoto,
} from './brand-pages';

const [command, ...options] = process.argv.slice(2);
const write = options.includes('write');
const only = options
  .find((option) => option.startsWith('only='))
  ?.slice(5)
  .split(',');

const dir = path.resolve('.ai/runtime/brand-products');
const listFile = path.join(dir, 'products.csv');
const foundFile = (key: string) => path.join(dir, 'found', `${key}.json`);
const draftFile = (slug: string) => path.join(dir, 'drafts', `${slug}.json`);
for (const sub of ['found', 'drafts'])
  mkdirSync(path.join(dir, sub), { recursive: true });

// A product's slug: its name, and the volume of a totispharma variant, as the volumes of one page are
// products of one name.
const slugOf = ({ name, volume }: { name: string; volume?: string }) =>
  slugify(
    volume && /^\d+(?:[.,]\d+)?-(?:ml|g)$/.test(volume)
      ? `${name} ${volume}`
      : name,
  );

const keep = (product: unknown) => {
  const found = foundProduct.parse(product);
  const file = foundFile(slugOf(found));
  // Two products of one name would be one row: say so rather than lose one.
  const before = saved(foundProduct, file, found.url) ?? !existsSync(file);
  if (!before) console.log(`${found.url}: назва як в іншого товару — ${file}`);
  writeFileSync(file, JSON.stringify(found));
};

// Lipss's price and photos from its shop's products.json, the text from the page: products.json's
// description is empty for its sets.
async function lipss(browser: Browser) {
  const response = await fetch('https://lipss.care/products.json?limit=250', {
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`lipss.care: відповів ${response.status}`);
  for (const product of shopifyProducts.parse(await response.json()).products) {
    const [variant] = product.variants;
    const prices = [variant.price, variant.compare_at_price ?? '0'].map(Number);
    const url = `https://lipss.care/products/${product.handle}`;
    try {
      keep({
        url,
        brand: 'lipss',
        name: product.title,
        price: Math.max(...prices),
        photos: product.images.map(({ src }) => src),
        text:
          (await pageText(browser, url)) +
          (variant.title === 'Default Title'
            ? ''
            : `\nВаріант: ${variant.title}`),
      });
      console.log(`знайдено lipss: ${product.title}`);
    } catch (error) {
      console.log(`${url}: ${aiFailure(error)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// What a Horoshop product page says of itself; a page of another kind is no product.
// It runs in the page as it is: no named function inside, which the script's bundler would wrap in
// a helper the page does not have.
const readProduct = () => {
  const meta = Object.fromEntries(
    [...document.querySelectorAll('meta[property]')].map((element) => [
      element.getAttribute('property'),
      element.getAttribute('content') ?? '',
    ]),
  );
  return {
    type: meta['og:type'] ?? '',
    // Descriptions there use h1 for their own headings: the product's is `.product-title`.
    name: document.querySelector('h1.product-title')?.textContent?.trim() ?? '',
    price: meta['product:price:amount'] ?? '',
    old: document.querySelector('.product-price__old-price')?.textContent ?? '',
    photo: meta['og:image'] ?? '',
  };
};

async function horoshop(browser: Browser, brand: string) {
  for (const url of await productUrls(brandSites[brand])) {
    const page = await browser.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      // Horoshop's check reloads the page once its cookie is set.
      await page.waitForFunction(
        () => (document.body?.innerText.length ?? 0) > 1500,
        undefined,
        { timeout: 20_000 },
      );
      const facts = await page.evaluate(readProduct);
      if (facts.type !== 'product') continue;
      // A sale shows the regular price struck through: ours is the regular one (2026-12-12).
      const price = Number((facts.old || facts.price).replace(/[^\d.]/g, ''));
      keep({
        url,
        brand,
        name: facts.name,
        price: price || undefined,
        photos: facts.photo ? [facts.photo] : [],
        text: tidy(await page.evaluate(readPage)),
      });
      console.log(`знайдено ${brand}: ${facts.name}`);
    } catch (error) {
      console.log(`${url}: ${aiFailure(error)}`);
    } finally {
      await page.close();
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

async function find() {
  const download = path.join(
    homedir(),
    'Downloads',
    'brand-products-pages.json',
  );
  if (existsSync(download)) {
    const pages = foundProducts.parse(
      JSON.parse(readFileSync(download, 'utf8')),
    );
    for (const page of Object.values(pages))
      keep({ ...page, text: tidy(page.text) });
    rmSync(download);
    console.log(`brand-products: із завантажень ${Object.keys(pages).length}`);
  }
  if (!options.includes('totispharma')) {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
      await lipss(browser);
      await horoshop(browser, 'dermafirm');
      await horoshop(browser, 'mediceuticals');
    } finally {
      await browser.close();
    }
  }
  const script = path.join(dir, 'save-products.js');
  writeFileSync(script, saveProducts());
  console.log(
    `brand-products: знайдено ${readdirSync(path.join(dir, 'found')).length}. Me line, Glymed+ і ` +
      `Innoaesthetics: у вкладці totispharma виконайте ${script}, натисніть його кнопку, потім ` +
      'find totispharma',
  );
}

const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
const columns = [
  'slug',
  'brand',
  'name',
  'volume',
  'unit',
  'price',
  'category',
  'set',
  'url',
];

// The brand's own line when the name says nothing of the category: Lipss is all lips.
const brandCategory: Record<string, string> = { lipss: 'face-lip-care' };

function list() {
  if (existsSync(listFile))
    throw new Error(
      `${listFile} вже є, і його могли виправити руками: видаліть його, щоб скласти заново`,
    );
  const lines = [columns];
  const left: string[] = [];
  for (const file of readdirSync(path.join(dir, 'found'))) {
    const found = foundProduct.parse(
      JSON.parse(readFileSync(path.join(dir, 'found', file), 'utf8')),
    );
    const category = categoryOf(found.name);
    if (category === null) {
      left.push(found.name);
      continue;
    }
    const volume =
      volumeOf(found.name) ?? volumeOf(found.volume?.replace(/-/g, ' ') ?? '');
    lines.push([
      slugOf(found),
      found.brand,
      found.name,
      String(volume?.volume ?? ''),
      volume?.volumeUnit ?? '',
      String(found.price ?? ''),
      category ?? brandCategory[found.brand] ?? '',
      /набір|set\b|kit\b|\+/i.test(found.name) ? 'так' : '',
      found.url,
    ]);
  }
  writeFileSync(
    listFile,
    lines.map((line) => line.map(cell).join(';')).join('\n') + '\n',
  );
  console.log(
    `brand-products: ${lines.length - 1} товарів у ${listFile}; перевірте категорії й приберіть зайве` +
      (left.length ? `\nне косметика, пропущено: ${left.join('; ')}` : ''),
  );
}

type Row = z.output<typeof brandProductRow>;

function rows(): Row[] {
  if (!existsSync(listFile))
    throw new Error(
      'Немає products.csv: спершу npm run brand-products -- list',
    );
  const [header, ...lines] = parseCsv(readFileSync(listFile, 'utf8'));
  return lines
    .map((line) =>
      Object.fromEntries(
        columns.map((column) => [column, line[header.indexOf(column)] ?? '']),
      ),
    )
    .filter(({ slug }) => slug.trim())
    .map((cells) => {
      const row = brandProductRow.safeParse(cells);
      if (!row.success)
        throw new Error(
          `products.csv, ${cells.slug}: ${row.error.issues.map(({ path, message }) => `${path.join('.')} — ${message}`).join('; ')}`,
        );
      return row.data;
    })
    .filter(({ slug }) => !only || only.includes(slug));
}

// A photo on white, as the client asked: the corners of one with a scene behind it are not.
async function onWhite(data: Buffer) {
  const { data: pixels, info } = await sharp(data)
    .flatten({ background: '#ffffff' })
    .resize(16, 16, { fit: 'fill' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const corners = [0, 15, 16 * 15, 16 * 16 - 1];
  return corners.every((at) =>
    [0, 1, 2].every((channel) => pixels[at * info.channels + channel] > 235),
  );
}

// The first of a product's photos that is on white, as a JPEG: totispharma's original, which is on
// nothing, laid on white; another site's as it is. None on white: the first, for photo-background.
async function photoOf(photos: string[]) {
  let first: Buffer | undefined;
  for (const photo of photos.slice(0, 8)) {
    const src = photo.startsWith('https://img.totispharma.com/')
      ? originalPhoto(photo)
      : photo;
    if (!src) continue;
    const response = await fetch(src, { signal: AbortSignal.timeout(30_000) });
    if (
      !response.ok ||
      !response.headers.get('content-type')?.startsWith('image/')
    )
      continue;
    const data = await sharp(Buffer.from(await response.arrayBuffer()))
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer();
    if (src.startsWith('https://totispharma.com/') || (await onWhite(data)))
      return { data, white: true };
    first ??= data;
  }
  return first && { data: first, white: false };
}

async function create() {
  if (write) photosReachBlob();
  const payload = await getPayload({ config });
  const apiKey = process.env.ANTHROPIC_API_KEY ?? '';
  const ids = async (collection: 'brands' | 'categories', slugs: string[]) =>
    new Map(
      (
        await payload.find({
          collection,
          where: { slug: { in: slugs } },
          pagination: false,
          depth: 0,
        })
      ).docs.map((doc) => [doc.slug!, doc.id]),
    );
  const all = rows();
  const brandIds = await ids('brands', [
    ...new Set(all.map(({ brand }) => brand)),
  ]);
  const categoryIds = await ids('categories', [
    ...new Set(all.map(({ category }) => category)),
  ]);
  let count = 0;
  for (const row of all) {
    const found = saved(foundProduct, foundFile(row.slug), row.url);
    if (!found) {
      console.log(`${row.slug}: сторінки немає у found/`);
      continue;
    }
    const { totalDocs } = await payload.count({
      collection: 'products',
      where: { slug: { equals: row.slug } },
    });
    if (totalDocs) {
      console.log(`${row.slug}: такий товар уже є — пропущено`);
      continue;
    }
    let draft = saved(brandDraft, draftFile(row.slug), row.url)?.draft;
    if (!draft && apiKey) {
      const request = aiDraftRequest.safeParse({
        name: row.name,
        material: found.text.slice(0, 30_000),
      });
      try {
        if (request.success) {
          draft = await draftTexts(
            apiKey,
            request.data.name,
            request.data.material,
          );
          writeFileSync(
            draftFile(row.slug),
            JSON.stringify({ url: row.url, draft }),
          );
        }
      } catch (error) {
        console.log(`${row.slug}: AI: ${aiFailure(error)}`);
      }
    }
    if (!draft) {
      console.log(`${row.slug}: текстів ще немає (drafts/${row.slug}.json)`);
      continue;
    }
    const category = categoryIds.get(row.category);
    console.log(
      `${row.slug}: ${row.brand}, ${row.category || 'без категорії'}, ` +
        `${row.price ? `${row.price / 100} грн` : 'без ціни'}, ${row.volume ?? ''} ${row.unit}`,
    );
    count++;
    if (!write) continue;
    let brand = brandIds.get(row.brand);
    if (!brand) {
      const seed = brands.find(({ slug }) => slug === row.brand);
      if (!seed)
        throw new Error(`${row.brand}: такого бренду немає в seed-data.ts`);
      brand = (
        await payload.create({
          collection: 'brands',
          locale: 'uk',
          data: seed,
          context: { disableRevalidate: true },
        })
      ).id;
      brandIds.set(row.brand, brand);
    }
    const product = (images: number[]) =>
      payload.create({
        collection: 'products',
        draft: true,
        locale: 'uk',
        // A draft: availability stays empty for the owner, and Payload checks the rest on publishing.
        data: {
          _status: 'draft',
          review: 'ai',
          name: row.name,
          slug: row.slug,
          brand,
          categories: category ? [category] : [],
          isSet: row.set === 'так',
          // Money is integer kopiyky (RULES.md), as brandProductRow gives it.
          price: row.price,
          volume: row.volume,
          volumeUnit: row.volume ? row.unit || undefined : undefined,
          images,
          ...textChanges({}, draft, inciFrom(found.text), row.url),
        },
        context: { disableRevalidate: true },
      });
    const photo = await photoOf(found.photos);
    try {
      if (photo)
        await withSitePhoto(payload, row.slug, row.name, photo.data, (id) =>
          product([id]),
        );
      else await product([]);
    } catch (error) {
      console.log(`${row.slug}: не створено — ${aiFailure(error)}`);
      continue;
    }
    if (photo && !photo.white)
      console.log(`${row.slug}: фото не на білому — для photo-background`);
    appendFileSync(path.join(dir, 'created.csv'), `${row.slug}\n`);
  }
  console.log(
    write
      ? `brand-products: створено чернеток ${count}`
      : `brand-products: буде створено ${count}; щоб створити — create write`,
  );
}

const commands: Record<string, () => Promise<void> | void> = {
  find,
  list,
  create,
};
if (!commands[command]) {
  console.error(
    'npm run brand-products -- find [totispharma] | list | create [write] [only=slug,slug]',
  );
  process.exit(1);
}
await commands[command]();
// Payload's database pool would keep the process waiting.
process.exit(0);
