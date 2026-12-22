// npm run photo-cutouts -- list [only=slug,slug] | write [only=…] | undo [only=…] — a cut-out beside
// every product photo, for the coloured shelves of the home page (task photo-cutouts). `list`, on a Mac
// alone, cuts every photo of every product out by its shape, writes the sheets and cutouts.csv to
// .ai/runtime/photo-cutouts/ and nothing to the database; the developer looks the sheets through,
// marks a photo to `skip` or, where the shape came out wrong (a mirror lid with holes), gives it a
// `threshold`: 249 or so cuts it by its white instead, a lower one takes more for background. The next
// `list` keeps the marks. `write` stores what the sheets showed as each photo's «Фото без фону»;
// `undo` deletes the cut-outs the script stored. Neither touches a photo or a gallery.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { getPayload } from 'payload';
import sharp, { type OverlayOptions } from 'sharp';
import type { z } from 'zod';

import { CUTOUT_INFIX } from '@/lib/constants';
import { cutout, productMask } from '@/lib/photo-cutout';
import { FRAME, paper } from '@/lib/photo-white';
import { photoCutoutRow } from '@/lib/validators';
import type { Media } from '@/payload-types';
import config from '@/payload.config';

import { isLocalDatabase, onlySlugs, photosReachBlob } from './brand-pages';
import {
  csvRows,
  cutoutSlug,
  galleryPhotos,
  original,
  stem,
  storedPhotos,
  textImage,
  writeCsv,
} from './photo-files';

const [command, ...options] = process.argv.slice(2);
const only = onlySlugs(options);

const dir = path.resolve('.ai/runtime/photo-cutouts');
const originals = path.join(dir, 'originals');
// The cut-outs, kept: only a new photo or threshold is cut again (delete out/ after a change to the
// rules in src/lib/photo-cutout.ts or photo-cutouts.swift).
const out = path.join(dir, 'out');
const listFile = path.join(dir, 'cutouts.csv');
for (const sub of [originals, out]) mkdirSync(sub, { recursive: true });

type Row = z.infer<typeof photoCutoutRow>;
const columns = [
  'slug',
  'live',
  'position',
  'media',
  'file',
  'status',
  'threshold',
  'skip',
] as const;
const outFile = (media: Media, threshold?: number) =>
  path.join(out, `${stem(media)}${threshold ? `-${threshold}` : ''}.webp`);
const asked = (slug: string) => !only || only.includes(slug);

const readRows = () => csvRows(listFile, columns, photoCutoutRow);

// The product's shape in a picture, by the Mac's Vision, or null when it sees none.
function shape(picture: Buffer) {
  const found = execFileSync('swift', ['src/db/photo-cutouts.swift'], {
    input: picture,
    stdio: ['pipe', 'pipe', 'inherit'],
    timeout: 60_000,
  });
  return found.length ? found : null;
}

// A photo's cut-out in out/, or why there is none.
async function cut(item: Media, { position, threshold }: Row) {
  const photo = await sharp(await original(item, originals))
    .autoOrient()
    // The frame of the photos on white; a bigger photo adds nothing on a shelf.
    .resize(FRAME.height, FRAME.height, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .png({ compressionLevel: 1 })
    .toBuffer();
  // A small photo is enlarged to that frame for a smooth edge, but only after Vision has seen it:
  // enlarged, it takes the floor for product.
  const { data, info } = await sharp(photo)
    .resize(FRAME.height, FRAME.height, { fit: 'inside' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const colour = paper(data, width, height);
  // Off white, a threshold tells nothing, and past a gallery's first photo, the one a shelf shows, it is
  // a scene or a swatch. A photo two products share has its place in the first of those asked for.
  if (!colour && (position > 1 || threshold)) return 'не на білому';
  const mask = await productMask(
    data,
    width,
    height,
    colour,
    () => shape(photo),
    threshold,
  );
  const file = mask && (await cutout(data, mask, width, height));
  if (!file) return 'товару не знайдено';
  writeFileSync(outFile(item, threshold), file);
  return '';
}

// Without Vision every photo would fail one by one: an empty picture tells at once.
async function requireVision() {
  const background = '#ffffff';
  const empty = sharp({
    create: { width: 64, height: 64, channels: 3, background },
  });
  try {
    shape(await empty.png().toBuffer());
  } catch (cause) {
    throw new Error(
      'list вирізає товар інструментом Vision від Apple: потрібен Mac з macOS 14 або новішою і Swift (xcode-select --install)',
      { cause },
    );
  }
}

async function list() {
  await requireVision();
  const before = existsSync(listFile) ? readRows() : [];
  const marks = new Map(before.map((row) => [row.media, row]));
  const payload = await getPayload({ config });
  const byId = new Map(
    (await storedPhotos(payload)).map((item) => [item.id, item]),
  );
  const everyProduct = { pagination: false, depth: 0, sort: 'slug' } as const;
  const [published, latest] = await Promise.all([
    payload.find({
      collection: 'products',
      where: { _status: { equals: 'published' } },
      ...everyProduct,
    }),
    payload.find({ collection: 'products', draft: true, ...everyProduct }),
  ]);

  const rows = new Map<number, Row>();
  for (const [id, { slug, live, position }] of galleryPhotos(
    published.docs,
    latest.docs,
    asked,
  )) {
    const item = byId.get(id);
    if (!item?.filename) continue;
    const mark = marks.get(id);
    const same = mark?.file === stem(item);
    rows.set(id, {
      slug,
      live: live ? 'так' : 'ні',
      position,
      media: id,
      file: stem(item),
      status: item.cutout ? 'вже має фото без фону' : '',
      threshold: same ? mark.threshold : undefined,
      skip: same ? mark.skip : '',
    });
  }
  // What a card and a shelf show first: the storefront's products and their first photos.
  const listed = [...rows.values()].sort(
    (a, b) =>
      Number(a.position > 1) - Number(b.position > 1) ||
      Number(b.live === 'так') - Number(a.live === 'так'),
  );
  for (const [k, row] of listed.entries()) {
    const item = byId.get(row.media)!;
    if (!row.status && !existsSync(outFile(item, row.threshold)))
      try {
        row.status = await cut(item, row);
      } catch (error) {
        row.status = `не прочитано: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}`;
      }
    if ((k + 1) % 50 === 0) console.log(`${k + 1} з ${listed.length}`);
  }
  const kept = only ? before.filter(({ media }) => !rows.has(media)) : [];
  writeCsv(listFile, [
    columns,
    ...[...listed, ...kept].map((row) =>
      columns.map((name) => row[name] ?? ''),
    ),
  ]);
  const pages = await sheets(listed, byId);
  console.log(
    `photo-cutouts: вирізано ${listed.filter(({ status }) => !status).length} з ${listed.length} фото; аркуші ${pages} у ${dir}, позначки — cutouts.csv; щоб записати — write`,
  );
}

// Forty photos a page, each cut-out on the shelf's lavender and on a dark ground, where a white edge
// shows; a photo without one stands as it is, under its reason.
async function sheets(rows: Row[], byId: Map<number, Media>) {
  const cell = { width: 400, height: 290 };
  const picture = { width: 200, height: 240 };
  const across = 5;
  const perPage = across * 8;
  const grounds = ['#b9a0de', '#4a4059'];
  let page = 0;
  for (let start = 0; start < rows.length; start += perPage) {
    const chunk = rows.slice(start, start + perPage);
    const layers: OverlayOptions[] = [];
    for (const [k, row] of chunk.entries()) {
      const left = (k % across) * cell.width;
      const top = Math.floor(k / across) * cell.height;
      const item = byId.get(row.media)!;
      const file = outFile(item, row.threshold);
      const why = row.status || (row.skip && 'skip');
      if (existsSync(file) && !row.status)
        for (const [n, background] of grounds.entries())
          layers.push({
            input: await sharp(file)
              .resize(picture.width - 20, picture.height - 20, {
                fit: 'contain',
                background,
              })
              .flatten({ background })
              .extend({ top: 10, bottom: 10, left: 10, right: 10, background })
              .png()
              .toBuffer(),
            left: left + n * picture.width,
            top,
          });
      else {
        const input = await original(item, originals)
          .then((source) =>
            sharp(source)
              .resize(picture.width, picture.height, {
                fit: 'contain',
                background: '#ffffff',
              })
              .png()
              .toBuffer(),
          )
          .catch(() => null);
        if (input) layers.push({ input, left, top });
      }
      layers.push({
        input: await textImage(
          [
            `${row.media} · ${row.slug}`.slice(0, 50),
            `фото ${row.position}, ${row.live === 'так' ? 'на вітрині' : 'чернетка'}${why && `: ${why}`}`,
          ],
          cell.width,
          cell.height - picture.height,
          why ? '#ff8a8f' : undefined,
        ),
        left,
        top: top + picture.height,
      });
    }
    page++;
    await sharp({
      create: {
        width: across * cell.width,
        height: Math.ceil(chunk.length / across) * cell.height,
        channels: 3,
        background: '#1b1d1a',
      },
    })
      .composite(layers)
      .jpeg({ quality: 85 })
      .toFile(path.join(dir, `sheet-${String(page).padStart(2, '0')}.jpg`));
  }
  return page;
}

// A copy of Production's database names the files Production serves from the shared Blob store: `undo`
// there would delete them under it.
function requireOwnFiles() {
  photosReachBlob();
  if (process.env.BLOB_READ_WRITE_TOKEN && isLocalDatabase())
    throw new Error(
      'Локальна база зі спільним сховищем Production: прибери BLOB_READ_WRITE_TOKEN',
    );
}

async function write() {
  if (!existsSync(listFile))
    throw new Error('Немає cutouts.csv: спершу npm run photo-cutouts -- list');
  requireOwnFiles();
  const rows = readRows().filter(
    ({ slug, status, skip }) => asked(slug) && !status && !skip,
  );
  const payload = await getPayload({ config });
  let count = 0;
  for (const row of rows) {
    const say = (what: string) =>
      console.log(`${row.slug}, фото ${row.media}: ${what}`);
    try {
      const photo = await payload.findByID({
        collection: 'media',
        id: row.media,
        depth: 0,
        locale: 'uk',
        disableErrors: true,
      });
      // Only what the sheet showed is written: a photo cropped since has another file, and a threshold
      // set since has none in out/.
      if (!photo || stem(photo) !== row.file) {
        say('змінилось після list — list ще раз');
        continue;
      }
      if (photo.cutout) {
        say('вже має фото без фону');
        continue;
      }
      const file = outFile(photo, row.threshold);
      if (!existsSync(file)) {
        say('цього порогу ще немає на аркуші — list ще раз');
        continue;
      }
      const data = readFileSync(file);
      // Each call has a context of its own: the storage plugin leaves `skipCloudStorage` in the object
      // it was given, and a second file with the same one would never reach Blob.
      const made = await payload.create({
        collection: 'media',
        locale: 'uk',
        data: { alt: photo.alt },
        file: {
          data,
          mimetype: 'image/webp',
          name: `${row.slug}${CUTOUT_INFIX}${crypto.randomUUID().slice(0, 8)}.webp`,
          size: data.length,
        },
        context: { disableRevalidate: true },
      });
      try {
        await payload.update({
          collection: 'media',
          id: photo.id,
          locale: 'uk',
          depth: 0,
          data: { cutout: made.id },
          context: { disableRevalidate: true },
        });
      } catch (error) {
        await payload.delete({
          collection: 'media',
          id: made.id,
          context: { disableRevalidate: true },
        });
        throw error;
      }
      count++;
    } catch (error) {
      say(`не записано — ${(error as Error).message}`);
    }
  }
  console.log(
    `photo-cutouts: записано ${count} з ${rows.length}. Вітрина покаже їх після деплою або однієї публікації в адмінці.`,
  );
}

// The database clears «Фото без фону» of the photo whose cut-out goes. One a crop has parted from its
// photo goes too: it is found by its name.
async function undo() {
  requireOwnFiles();
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'media',
    where: { filename: { like: CUTOUT_INFIX } },
    pagination: false,
    depth: 0,
  });
  let count = 0;
  for (const file of docs) {
    const { id, filename } = file;
    const slug = cutoutSlug(file);
    if (!slug) console.log(`${filename}: лишаю, це вже не файл скрипта`);
    if (!slug || !asked(slug)) continue;
    try {
      await payload.delete({
        collection: 'media',
        id,
        context: { disableRevalidate: true },
      });
      count++;
    } catch (error) {
      console.log(`${filename}: не прибрано — ${(error as Error).message}`);
    }
  }
  console.log(`photo-cutouts: прибрано фото без фону: ${count}`);
}

const commands: Record<string, () => Promise<void>> = { list, write, undo };
if (!commands[command]) {
  console.error(
    'npm run photo-cutouts -- list [only=slug,slug] | write [only=…] | undo [only=…]',
  );
  process.exit(1);
}
await commands[command]();
// Payload's database pool would keep the process waiting.
process.exit(0);
