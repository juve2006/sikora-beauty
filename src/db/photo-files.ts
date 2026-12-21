// What photo-white and photo-cutouts share: the store's photos, their files kept between runs, and
// the tables the developer marks.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { sql, type PostgresAdapter } from '@payloadcms/db-postgres';
import type { Payload } from 'payload';
import sharp from 'sharp';
import type { z } from 'zod';

import { CUTOUT_INFIX } from '@/lib/constants';
import { csvCell, csvText, parseCsv } from '@/lib/prices';
import type { Media, Product } from '@/payload-types';

export const idOf = (image: number | Media) =>
  typeof image === 'number' ? image : image.id;

// Files kept between runs by the photo's id and its file: the admin's crop keeps the id and gives the
// file a new name in Blob (adr-20261130-photo-crop-with-sharp), on the disk only a new size.
export const stem = ({ id, filename, filesize }: Media) =>
  `${id}-${filesize}-${path.parse(filename ?? '').name}`;

type Gallery = Pick<Product, 'slug' | 'images'>;

// Every photo of the products' galleries once, with its place there: the storefront's galleries first,
// then the latest versions', where a draft's photos are and those of an edit not published yet. A photo
// two products share goes to the first of those `asked` for.
export function galleryPhotos(
  published: Gallery[],
  latest: Gallery[],
  asked: (slug: string) => boolean,
) {
  const photos = new Map<
    number,
    { slug: string; live: boolean; position: number }
  >();
  for (const [products, live] of [
    [published, true],
    [latest, false],
  ] as const)
    for (const { slug, images } of products) {
      if (!slug || !asked(slug)) continue;
      for (const [k, image] of (images ?? []).entries())
        if (!photos.has(idOf(image)))
          photos.set(idOf(image), { slug, live, position: k + 1 });
    }
  return photos;
}

// The product a cut-out of the script is of, by its name: `<slug>-cutout-<random>`, and Blob's own
// suffix after it. One the owner has cropped has a second suffix and is theirs; so is one uploaded in
// the browser, whatever its name: only those have an `_objectKey`.
export const cutoutSlug = ({ filename, _objectKey }: Partial<Media>) =>
  _objectKey
    ? undefined
    : new RegExp(
        `^(.+)${CUTOUT_INFIX}[0-9a-f]{8}(?:-[A-Za-z0-9]{30})?\\.webp$`,
      ).exec(filename ?? '')?.[1];

// Every photo of the store, at its public address. Without the Blob token the adapter is off and
// Payload reads a photo's url as its own `/api/media/file/…`, which has no file here; the column keeps
// the address the photo was saved with, and `list`, which writes nothing, needs no token.
export async function storedPhotos(payload: Payload) {
  const media = (
    await payload.find({
      collection: 'media',
      pagination: false,
      depth: 0,
      locale: 'uk',
    })
  ).docs;
  const { rows } = await (
    payload.db as unknown as PostgresAdapter
  ).drizzle.execute<{
    id: number;
    url: string | null;
  }>(sql`select id, url from media`);
  const saved = new Map(rows.map(({ id, url }) => [Number(id), url]));
  for (const item of media) item.url = saved.get(item.id) || item.url;
  return media;
}

// A photo's file, kept in `folder` for the next run: from Blob, or from the disk for a local database.
export async function original(media: Media, folder: string) {
  const file = path.join(
    folder,
    `${stem(media)}${path.extname(media.filename ?? '') || '.img'}`,
  );
  if (existsSync(file)) return file;
  if (!media.url) throw new Error('у фото немає адреси');
  if (/^https?:\/\//.test(media.url)) {
    const response = await fetch(media.url, {
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  } else copyFileSync(path.resolve('media', media.filename ?? ''), file);
  return file;
}

// The rows of a table the developer may have marked, checked; the first wrong cell is named.
export function csvRows<S extends z.ZodType>(
  file: string,
  names: readonly string[],
  schema: S,
): z.output<S>[] {
  const [header, ...lines] = parseCsv(readFileSync(file, 'utf8'));
  return lines
    .filter((line) => line.some((cell) => cell.trim()))
    .map((line) => {
      const cells = Object.fromEntries(
        names.map((name) => [name, line[header.indexOf(name)] ?? '']),
      );
      const row = schema.safeParse(cells);
      if (!row.success)
        throw new Error(
          `${path.basename(file)}, ${cells.slug}: ${row.error.issues.map(({ path, message }) => `${path.join('.')} — ${message}`).join('; ')}`,
        );
      return row.data;
    });
}

export const writeCsv = (
  file: string,
  rows: readonly (readonly (string | number)[])[],
) =>
  writeFileSync(
    file,
    csvText(rows.map((row) => row.map((value) => csvCell(String(value))))),
  );

// Lines of text for a sheet, as a picture to lay on it.
export function textImage(
  lines: string[],
  width: number,
  height: number,
  colour = '#e9e4da',
) {
  const escape = (text: string) =>
    text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`);
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${lines
        .map(
          (line, k) =>
            `<text x="6" y="${22 + k * 20}" font-family="Helvetica" font-size="15" fill="${colour}">${escape(line)}</text>`,
        )
        .join('')}</svg>`,
    ),
  )
    .png()
    .toBuffer();
}
