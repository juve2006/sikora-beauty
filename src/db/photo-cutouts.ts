// npm run photo-cutouts -- list [only=slug,slug] | write [only=…] | undo [only=…] — a cut-out beside
// every product photo, for the coloured shelves of the home page (task photo-cutouts). `list` cuts
// every photo of every product out of its white, writes the sheets and cutouts.csv to
// .ai/runtime/photo-cutouts/ and nothing to the database; the developer looks the sheets through,
// marks a photo to `skip` or gives it its own `threshold` (a lower one takes more for background) and
// runs `list` again, which keeps the marks. `write` stores what the sheets showed as each photo's
// «Фото без фону»; `undo` deletes the cut-outs the script stored. Neither touches a photo or a gallery.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { getPayload } from 'payload';
import sharp, { type OverlayOptions } from 'sharp';
import type { z } from 'zod';

import { CUTOUT } from '@/lib/constants';
import { cutout, silhouette } from '@/lib/photo-cutout';
import { paper } from '@/lib/photo-white';
import { photoCutoutRow } from '@/lib/validators';
import type { Media } from '@/payload-types';
import config from '@/payload.config';

import { isLocalDatabase, photosReachBlob } from './brand-pages';
import {
  csvRows,
  idOf,
  original,
  stem,
  storedPhotos,
  textImage,
} from './photo-files';

const [command, ...options] = process.argv.slice(2);
const only = options
  .find((option) => option.startsWith('only='))
  ?.slice(5)
  .split(',');

const dir = path.resolve('.ai/runtime/photo-cutouts');
const originals = path.join(dir, 'originals');
// The cut-outs, kept: only a new photo or threshold is cut again (delete out/ after a change to the
// rules in src/lib/photo-cutout.ts).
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

const readRows = () =>
  csvRows(listFile, [...columns], (cells) => {
    const row = photoCutoutRow.safeParse(cells);
    if (!row.success)
      throw new Error(
        `cutouts.csv, ${cells.slug}: ${row.error.issues.map(({ path, message }) => `${path.join('.')} — ${message}`).join('; ')}`,
      );
    return row.data;
  });

// A photo's cut-out in out/, or why there is none.
async function cut(item: Media, threshold?: number) {
  const { data, info } = await sharp(await original(item, originals))
    .autoOrient()
    // The frame of the photos on white; a bigger photo adds nothing on a shelf.
    .resize(1700, 1700, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const colour = paper(data, width, height);
  if (!colour) return 'не на білому';
  const mask = silhouette(data, width, height, colour, threshold);
  const file = mask && (await cutout(data, mask, width, height));
  if (!file) return 'товару не знайдено';
  writeFileSync(outFile(item, threshold), file);
  return '';
}

async function list() {
  const before = existsSync(listFile) ? readRows() : [];
  const marks = new Map(before.map((row) => [row.media, row]));
  const payload = await getPayload({ config });
  const byId = new Map(
    (await storedPhotos(payload)).map((item) => [item.id, item]),
  );
  const everyProduct = { pagination: false, depth: 0, sort: 'slug' } as const;
  const [published, products] = await Promise.all([
    payload.find({
      collection: 'products',
      where: { _status: { equals: 'published' } },
      ...everyProduct,
    }),
    // A draft's gallery is in its latest version.
    payload.find({ collection: 'products', draft: true, ...everyProduct }),
  ]);
  const live = new Set(published.docs.map(({ id }) => id));

  // A photo two products share is cut once, for the first.
  const rows = new Map<number, Row>();
  for (const { id, slug, images } of products.docs) {
    if (!slug || !asked(slug)) continue;
    for (const [k, image] of (images ?? []).entries()) {
      const item = byId.get(idOf(image));
      if (!item?.filename || rows.has(item.id)) continue;
      const mark = marks.get(item.id);
      const same = mark?.file === item.filename;
      rows.set(item.id, {
        slug,
        live: live.has(id) ? 'так' : 'ні',
        position: k + 1,
        media: item.id,
        file: item.filename,
        status: item.cutout ? 'вже має копію' : '',
        threshold: same ? mark.threshold : undefined,
        skip: same ? mark.skip : '',
      });
    }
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
        row.status = await cut(item, row.threshold);
      } catch (error) {
        row.status = `не прочитано: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}`;
      }
    if ((k + 1) % 50 === 0) console.log(`${k + 1} з ${listed.length}`);
  }
  const kept = only ? before.filter(({ media }) => !rows.has(media)) : [];
  writeFileSync(
    listFile,
    '\uFEFF' +
      [
        columns,
        ...[...listed, ...kept].map((row) =>
          columns.map((name) => row[name] ?? ''),
        ),
      ]
        .map((cells) => cells.join(';'))
        .join('\r\n') +
      '\r\n',
  );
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
function ownFiles() {
  photosReachBlob();
  if (process.env.BLOB_READ_WRITE_TOKEN && isLocalDatabase())
    throw new Error(
      'Локальна база зі спільним сховищем Production: прибери BLOB_READ_WRITE_TOKEN',
    );
}

async function write() {
  if (!existsSync(listFile))
    throw new Error('Немає cutouts.csv: спершу npm run photo-cutouts -- list');
  ownFiles();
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
      // Only what the sheet showed is written: a photo cropped since has a new file, and a threshold
      // set since has none in out/.
      if (!photo || photo.filename !== row.file) {
        say('змінилось після list — list ще раз');
        continue;
      }
      if (photo.cutout) {
        say('вже має копію');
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
          name: `${row.slug}${CUTOUT}${crypto.randomUUID().slice(0, 8)}.webp`,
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
  ownFiles();
  const payload = await getPayload({ config });
  const made = new RegExp(`^(.+)${CUTOUT}[0-9a-f]{8}.*\\.webp$`);
  const { docs } = await payload.find({
    collection: 'media',
    where: { filename: { like: CUTOUT } },
    pagination: false,
    depth: 0,
  });
  let count = 0;
  for (const { id, filename } of docs) {
    const slug = filename?.match(made)?.[1];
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
  console.log(`photo-cutouts: прибрано копій ${count}`);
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
