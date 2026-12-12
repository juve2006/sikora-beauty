// npm run brand-texts -- match | read | apply [write] [only=slug,slug] — product texts from each
// brand's own site (src/lib/brand-sites.ts; task brand-site-descriptions). Three steps, and a person
// reads what each made before the next:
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
import { getPayload } from 'payload';
import type { z } from 'zod';

import { aiFailure, draftTexts } from '@/lib/ai-draft-call';
import {
  bestMatch,
  brandSites,
  inciFrom,
  otherEdits,
  sitemapLocs,
  staleEnglish,
  textChanges,
  type BrandSite,
} from '@/lib/brand-sites';
import { parseCsv } from '@/lib/prices';
import {
  aiDraftRequest,
  brandDraft,
  brandPage,
  brandPages,
} from '@/lib/validators';
import config from '@/payload.config';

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
for (const sub of ['pages', 'drafts'])
  mkdirSync(path.join(dir, sub), { recursive: true });

// A file saved for this very address, or nothing: a fixed pair in matches.csv reads its page again.
// A file is read like any input from outside (RULES.md): a page may come from a download.
function saved<T extends z.ZodType<{ url: string }>>(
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

type Row = { slug: string; brand: string; name: string; url: string };

function rows(): Row[] {
  if (!existsSync(matchesFile))
    throw new Error('Немає matches.csv: спершу npm run brand-texts -- match');
  const [header, ...lines] = parseCsv(readFileSync(matchesFile, 'utf8'));
  const at = (column: string) => header.indexOf(column);
  return lines
    .map((line) => ({
      slug: line[at('slug')],
      brand: line[at('brand')],
      name: line[at('name')],
      url: line[at('url')]?.trim() ?? '',
    }))
    .filter(({ slug, url }) => url && (!only || only.includes(slug)));
}

async function productUrls(site: BrandSite) {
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

// The page's text as a reader sees it, with the tabs a page hides opened: what is in them —
// how to use, the composition — is what we came for. Runs in the browser, as it is: it may use
// nothing from this module.
const readPage = () => {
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
const savePages = (pages: [string, string][]) => `(async () => {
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
  const button = document.createElement('button');
  button.textContent = 'Зберегти сторінок: ' + Object.keys(pages).length;
  button.style.cssText = 'position: fixed; top: 16px; right: 16px; z-index: 2147483647; padding: 12px 16px';
  button.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(pages)], { type: 'application/json' }));
    link.download = 'brand-texts-pages.json';
    link.click();
    button.remove();
  };
  document.body.append(button);
})();
`;

// The whole page, for its INCI wherever it stands; only what goes to AI is capped.
const tidy = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');

async function pageText(browser: Browser, url: string) {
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
    const others = live ? otherEdits(product, live) : [];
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
    const english = await payload.findByID({
      collection: 'products',
      id: product.id,
      draft: true,
      locale: 'en',
      fallbackLocale: false,
      depth: 0,
    });
    const stale = staleEnglish(changes, english);
    console.log(
      `${row.slug}: ${live ? 'на сайт' : 'у чернетку'} ${fields.join(', ')}` +
        (stale.length ? ` — англійська застаріла: ${stale.join(', ')}` : ''),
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

const commands: Record<string, () => Promise<void>> = { match, read, apply };
if (!commands[command]) {
  console.error(
    'npm run brand-texts -- match | read | apply [write] [only=slug,slug]',
  );
  process.exit(1);
}
await commands[command]();
// Payload's database pool would keep the process waiting.
process.exit(0);
