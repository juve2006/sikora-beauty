// npm run brand-texts -- match | read | apply | photos [write] [only=slug,slug] — product texts and
// photos from each brand's own site (src/lib/brand-sites.ts; task brand-site-descriptions). A person
// reads what each step made before the next:
//   match  pairs our products of those brands with their pages into matches.csv: check every pair,
//          fix or empty its `url` (`guess` is a pair at 0.5 or below, too weak to take on its own). Writes nothing to
//          the database, and never over a matches.csv that exists.
//   read   saves the text of every page in the file, Chrome reading a page every 2 s per site.
//          totispharma's pages are read in the developer's own Chrome, past Cloudflare's check:
//          `save-pages.js`, run in a tab of the site, reads the pages still missing, one every 2 s,
//          and its button has the browser download them as brand-texts-pages.json, which the next
//          `read` takes from ~/Downloads. Nobody retypes a page, so its INCI stays copied
//          (adr-20261028-reviewed-ai-content-drafts).
//   apply  drafts the texts with «Заповнити з AI»'s model and prompt and prints what would change.
//          With `write` a product on the storefront gets them published at once, as «Перевірено»
//          (the developer's decision); one not published yet is saved as a draft marked «Чернетка
//          AI — перевірте», which waits for a person to read, mark «Перевірено» and publish. The
//          texts before stay in the product's versions. Until a draft is published the owner's new
//          prices go into it too (adr-20261029-catalog-import): write in batches (`only=`) reviewed
//          at once. The storefront shows what was published after the next publish in the admin:
//          outside a Next request nothing refreshes it (src/collections/revalidate.ts).
//   photos totispharma's photo of the product's own volume, on white, in place of its photos: there
//          it is the product and its box on nothing, the look the client asked for (2026-12-11).
//          Its pages are read as `read`'s, by `save-photos.js` and brand-texts-photos.json. With
//          `write` it goes on the storefront or into the draft as the texts did; the photos before
//          stay in «Фото». Other sites' photos wait for task photo-background.
// The files are in .ai/runtime/brand-texts/ (gitignored); the database is DATABASE_URL's, as with
// seed:catalog. Payload's own parser takes `--flags` away from a script, so the words have none.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { chromium, type Browser } from '@playwright/test';
import { getPayload, type Payload } from 'payload';
import sharp from 'sharp';

import { aiFailure, draftTexts } from '@/lib/ai-draft-call';
import {
  bestMatch,
  brandSites,
  inciFrom,
  originalPhoto,
  otherEdits,
  staleEnglish,
  textChanges,
  variantFor,
  type BrandSite,
} from '@/lib/brand-sites';
import { medicalClaims } from '@/lib/claims';
import { parseCsv } from '@/lib/prices';
import {
  aiDraftRequest,
  brandDraft,
  brandPage,
  brandPages,
  brandMatchRow,
  brandPhotoPages,
  brandPhotos,
} from '@/lib/validators';
import config from '@/payload.config';

import {
  pageText,
  photosReachBlob,
  productUrls,
  saved,
  savePages,
  savePhotos,
  tidy,
  withSitePhoto,
} from './brand-pages';

const [command, ...options] = process.argv.slice(2);
const write = options.includes('write');
const only = options
  .find((option) => option.startsWith('only='))
  ?.slice(5)
  .split(',');

const dir = path.resolve('.ai/runtime/brand-texts');
const matchesFile = path.join(dir, 'matches.csv');
const pageFile = (slug: string) => path.join(dir, 'pages', `${slug}.json`);
const draftFile = (slug: string) => path.join(dir, 'drafts', `${slug}.json`);
const photoFile = (slug: string) => path.join(dir, 'photos', `${slug}.json`);
for (const sub of ['pages', 'drafts', 'photos'])
  mkdirSync(path.join(dir, sub), { recursive: true });

type Row = { slug: string; brand: string; name: string; url: string };

function rows(): Row[] {
  if (!existsSync(matchesFile))
    throw new Error('Немає matches.csv: спершу npm run brand-texts -- match');
  const [header, ...lines] = parseCsv(readFileSync(matchesFile, 'utf8'));
  const at = (column: string) => header.indexOf(column);
  return lines
    .filter((line) => line[at('slug')]?.trim())
    .map((line) => {
      const row = brandMatchRow.safeParse({
        slug: line[at('slug')],
        brand: line[at('brand')] ?? '',
        name: line[at('name')] ?? '',
        url: line[at('url')]?.trim() ?? '',
      });
      if (!row.success)
        throw new Error(
          `matches.csv, ${line[at('slug')]}: ${row.error.issues.map(({ message }) => message).join('; ')}`,
        );
      return row.data;
    })
    .filter(({ slug, url }) => url && (!only || only.includes(slug)));
}

// Someone's unpublished edits of a product on the storefront, in every language: publishing the
// script's change from its latest version would publish them too (otherEdits).
async function unpublishedEdits(payload: Payload, slug: string) {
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

async function match() {
  if (existsSync(matchesFile))
    throw new Error(
      `${matchesFile} вже є, і його могли виправити руками: видаліть його, щоб зіставити заново`,
    );
  const payload = await getPayload({ config });
  const brands = await payload.find({
    collection: 'brands',
    where: { slug: { in: Object.keys(brandSites) } },
    pagination: false,
    depth: 0,
  });
  const urls = new Map<BrandSite, Promise<string[]>>();
  const lines = [['slug', 'brand', 'name', 'score', 'url', 'guess']];
  for (const brand of brands.docs) {
    const site = brandSites[brand.slug!];
    if (!urls.has(site)) urls.set(site, productUrls(site));
    const products = await payload.find({
      collection: 'products',
      where: { brand: { equals: brand.id } },
      draft: true,
      locale: 'uk',
      pagination: false,
      depth: 0,
    });
    for (const product of products.docs) {
      const { url, score } = bestMatch(product.name, await urls.get(site)!);
      const sure = score > 0.5;
      lines.push([
        product.slug ?? '',
        brand.slug!,
        product.name,
        score.toFixed(2),
        sure ? url : '',
        sure ? '' : url,
      ]);
    }
  }
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  writeFileSync(
    matchesFile,
    lines.map((line) => line.map(cell).join(';')).join('\n') + '\n',
  );
  const paired = lines.filter((line) => line[4]).length - 1;
  console.log(
    `brand-texts: ${lines.length - 1} товарів, з парою ${paired}; перевірте ${matchesFile}`,
  );
}

async function read() {
  const missing: Row[] = [];
  const failed: string[] = [];
  const last = new Map<string, number>();
  let browser: Browser | undefined;
  let count = 0;
  const download = path.join(homedir(), 'Downloads', 'brand-texts-pages.json');
  const downloaded = existsSync(download)
    ? brandPages.parse(JSON.parse(readFileSync(download, 'utf8')))
    : {};
  for (const row of rows()) {
    if (saved(brandPage, pageFile(row.slug), row.url)) continue;
    if (brandSites[row.brand]?.read !== 'browser') {
      const page = downloaded[row.slug];
      if (page?.url === row.url) {
        const text = tidy(page.text);
        writeFileSync(
          pageFile(row.slug),
          JSON.stringify({ url: row.url, text }),
        );
        count++;
        console.log(`прочитано ${row.slug} (із завантажень)`);
      } else missing.push(row);
      continue;
    }
    // A page every 2 s per site: dermafirm's robots.txt asks for it.
    const host = new URL(row.url).host;
    const wait = (last.get(host) ?? 0) + 2000 - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    last.set(host, Date.now());
    browser ??= await chromium.launch({ channel: 'chrome' });
    try {
      const text = await pageText(browser, row.url);
      writeFileSync(pageFile(row.slug), JSON.stringify({ url: row.url, text }));
      count++;
      console.log(`прочитано ${row.slug}`);
    } catch (error) {
      failed.push(`${row.slug} ${row.url}: ${aiFailure(error)}`);
    }
  }
  await browser?.close();
  if (existsSync(download)) rmSync(download);
  console.log(`brand-texts: прочитано ${count}`);
  if (failed.length) console.log(`не вдалося:\n${failed.join('\n')}`);
  if (missing.length) {
    const script = path.join(dir, 'save-pages.js');
    writeFileSync(
      script,
      savePages(missing.map(({ slug, url }) => [slug, url])),
    );
    console.log(
      `чекають на звичайний Chrome (${missing.length}): у вкладці сайту виконайте ${script}, ` +
        'натисніть його кнопку, потім read ще раз:\n' +
        missing.map(({ slug, url }) => `${slug} ${url}`).join('\n'),
    );
  }
}

async function apply() {
  const payload = await getPayload({ config });
  const apiKey = process.env.ANTHROPIC_API_KEY ?? '';
  let changed = 0;
  let published = 0;
  for (const row of rows()) {
    const page = saved(brandPage, pageFile(row.slug), row.url);
    if (!page) {
      console.log(`${row.slug}: сторінку ще не прочитано`);
      continue;
    }
    const found = await payload.find({
      collection: 'products',
      where: { slug: { equals: row.slug } },
      draft: true,
      locale: 'uk',
      limit: 1,
      depth: 0,
    });
    const product = found.docs[0];
    if (!product) {
      console.log(`${row.slug}: товару немає в базі`);
      continue;
    }
    // Paid once: a rerun reads the draft it saved.
    let draft = saved(brandDraft, draftFile(row.slug), row.url)?.draft;
    if (!draft) {
      if (!apiKey) throw new Error('Немає ANTHROPIC_API_KEY: AI нічим писати');
      // What «Заповнити з AI» takes, so the model reads no more of a page than there.
      const request = aiDraftRequest.safeParse({
        name: product.name,
        material: page.text.slice(0, 30_000),
      });
      if (!request.success) {
        console.log(`${row.slug}: ${request.error.issues[0].message}`);
        continue;
      }
      try {
        draft = await draftTexts(
          apiKey,
          request.data.name,
          request.data.material,
        );
      } catch (error) {
        console.log(`${row.slug}: AI: ${aiFailure(error)}`);
        continue;
      }
      writeFileSync(
        draftFile(row.slug),
        JSON.stringify({ url: row.url, draft }),
      );
    }
    // A product on the storefront gets its texts published at once, unless someone's unpublished
    // edit would go out with them (the developer's decision, 2026-12-11); one nobody sees yet
    // waits as «Чернетка AI».
    const live = (
      await payload.find({
        collection: 'products',
        where: {
          slug: { equals: row.slug },
          _status: { equals: 'published' },
        },
        locale: 'uk',
        limit: 1,
        depth: 0,
      })
    ).docs[0];
    const others = live ? await unpublishedEdits(payload, row.slug) : [];
    if (others.length) {
      console.log(
        `${row.slug}: на сайті, і в чернетці є чужі зміни (${others.join(', ')}) — пропущено`,
      );
      continue;
    }
    const changes = textChanges(
      live ?? product,
      draft,
      inciFrom(page.text),
      row.url,
    );
    const fields = Object.keys(changes).filter((key) => key !== 'inciSource');
    if (!fields.length) {
      console.log(`${row.slug}: без змін`);
      continue;
    }
    // A rerun must not undo a person: once a version of the product held one of these texts, a
    // different one now is someone's edit.
    const mark = (
      ['shortDescription', 'purpose', 'howToUse', 'warnings'] as const
    ).find((field) => draft[field].trim());
    const written =
      mark &&
      (
        await payload.findVersions({
          collection: 'products',
          where: {
            parent: { equals: product.id },
            [`version.${mark}`]: { equals: draft[mark].trim() },
          },
          locale: 'uk',
          limit: 1,
          depth: 0,
        })
      ).totalDocs;
    if (written) {
      console.log(
        `${row.slug}: уже записано раніше, і тексти відтоді змінили — пропущено`,
      );
      continue;
    }
    const english = await payload.findByID({
      collection: 'products',
      id: product.id,
      draft: true,
      locale: 'en',
      fallbackLocale: false,
      depth: 0,
    });
    const stale = staleEnglish(changes, english);
    // The admin flags these as a person types; a text the script publishes is flagged here.
    const claims = medicalClaims(JSON.stringify(changes));
    console.log(
      `${row.slug}: ${live ? 'на сайт' : 'у чернетку'} ${fields.join(', ')}` +
        (stale.length ? ` — англійська застаріла: ${stale.join(', ')}` : '') +
        (claims.length ? ` — медичні слова: ${claims.join(', ')}` : ''),
    );
    if (live) published++;
    else changed++;
    if (!write) continue;
    // Payload publishes by `_status`, from the product's latest version: «Перевірено» is the only
    // status requireReview lets out.
    await payload.update({
      collection: 'products',
      id: product.id,
      locale: 'uk',
      draft: !live,
      data: live
        ? { ...changes, review: 'reviewed', _status: 'published' }
        : { ...changes, review: 'ai' },
      // Revalidation throws outside a Next request (src/collections/revalidate.ts).
      context: { disableRevalidate: true },
    });
  }
  console.log(
    write
      ? `brand-texts: опубліковано ${published}, збережено чернеток ${changed}; поки чернетки не ` +
          'перевірено, нові ціни йдуть у них. Сайт покаже опубліковане після першої публікації в адмінці'
      : `brand-texts: на сайт ${published}, у чернетку ${changed}; щоб зберегти — apply write`,
  );
}

async function photos() {
  if (write) photosReachBlob();
  const download = path.join(homedir(), 'Downloads', 'brand-texts-photos.json');
  if (existsSync(download)) {
    const pages = brandPhotoPages.parse(
      JSON.parse(readFileSync(download, 'utf8')),
    );
    for (const [slug, page] of Object.entries(pages))
      writeFileSync(photoFile(slug), JSON.stringify(page));
    rmSync(download);
  }
  // The pages still to read go to the developer's Chrome first: they need no database.
  const here = rows().filter(
    ({ url }) => new URL(url).host === 'totispharma.com',
  );
  const missing = here.filter(
    ({ slug, url }) => !saved(brandPhotos, photoFile(slug), url),
  );
  if (missing.length) {
    const script = path.join(dir, 'save-photos.js');
    writeFileSync(
      script,
      savePhotos(missing.map(({ slug, url }) => [slug, url])),
    );
    console.log(
      `чекають на звичайний Chrome (${missing.length}): у вкладці totispharma виконайте ${script}, ` +
        'натисніть його кнопку, потім photos ще раз',
    );
  }
  const ready = here.filter((row) => !missing.includes(row));
  if (!ready.length) return;
  const payload = await getPayload({ config });
  let published = 0;
  let changed = 0;
  for (const row of ready) {
    const page = saved(brandPhotos, photoFile(row.slug), row.url)!;
    const product = (
      await payload.find({
        collection: 'products',
        where: { slug: { equals: row.slug } },
        draft: true,
        locale: 'uk',
        limit: 1,
        depth: 0,
      })
    ).docs[0];
    if (!product) {
      console.log(`${row.slug}: товару немає в базі`);
      continue;
    }
    const variant = variantFor(
      page.variants,
      product.volume,
      product.volumeUnit,
    );
    const src = variant && originalPhoto(variant.image);
    if (!src) {
      console.log(
        `${row.slug}: немає фото для ${product.volume ?? '?'} ${product.volumeUnit ?? ''}: ` +
          page.variants.map(({ url }) => url).join(', '),
      );
      continue;
    }
    // Once: a photo the script saved for this product, shown or not, means a person may have put
    // the gallery back since, and a rerun must not undo that.
    const before = await payload.find({
      collection: 'media',
      where: { filename: { contains: `${row.slug}-site-` } },
      pagination: false,
      depth: 0,
    });
    if (
      before.docs.some(({ filename }) =>
        filename?.startsWith(`${row.slug}-site-`),
      )
    ) {
      console.log(`${row.slug}: фото вже записано раніше — пропущено`);
      continue;
    }
    const live = (
      await payload.find({
        collection: 'products',
        where: {
          slug: { equals: row.slug },
          _status: { equals: 'published' },
        },
        locale: 'uk',
        limit: 1,
        depth: 0,
      })
    ).docs[0];
    // Publishing the photo publishes the whole latest version: only when it is the storefront's.
    const others = live ? await unpublishedEdits(payload, row.slug) : [];
    if (others.length) {
      console.log(
        `${row.slug}: на сайті, і в чернетці є інші зміни (${others.join(', ')}) — пропущено`,
      );
      continue;
    }
    console.log(`${row.slug}: ${live ? 'на сайт' : 'у чернетку'} ${src}`);
    if (live) published++;
    else changed++;
    if (!write) continue;
    const response = await fetch(src, { signal: AbortSignal.timeout(30_000) });
    if (
      !response.ok ||
      !response.headers.get('content-type')?.startsWith('image/')
    ) {
      console.log(`${row.slug}: фото не завантажилось (${response.status})`);
      continue;
    }
    const data = await sharp(Buffer.from(await response.arrayBuffer()))
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 90 })
      .toBuffer();
    await withSitePhoto(payload, row.slug, product.name, data, (id) =>
      payload.update({
        collection: 'products',
        id: product.id,
        locale: 'uk',
        draft: !live,
        data: live ? { images: [id], _status: 'published' } : { images: [id] },
        context: { disableRevalidate: true },
      }),
    );
  }
  console.log(
    write
      ? `brand-texts: фото опубліковано ${published}, у чернетки ${changed}`
      : `brand-texts: фото на сайт ${published}, у чернетку ${changed}; щоб зберегти — photos write`,
  );
}

const commands: Record<string, () => Promise<void>> = {
  match,
  read,
  apply,
  photos,
};
if (!commands[command]) {
  console.error(
    'npm run brand-texts -- match | read | apply | photos [write] [only=slug,slug]',
  );
  process.exit(1);
}
await commands[command]();
// Payload's database pool would keep the process waiting.
process.exit(0);
