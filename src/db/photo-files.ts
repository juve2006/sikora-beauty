// What photo-white and photo-cutouts share: the store's photos, their files kept between runs, and
// the tables the developer marks.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { sql, type PostgresAdapter } from '@payloadcms/db-postgres';
import type { Payload } from 'payload';
import sharp from 'sharp';

import { parseCsv } from '@/lib/prices';
import type { Media } from '@/payload-types';

export const idOf = (image: number | Media) =>
  typeof image === 'number' ? image : image.id;

// Files kept between runs by the photo's id and its file name: the admin's crop keeps the id and
// gives the file a new name (adr-20261130-photo-crop-with-sharp).
export const stem = (media: Media) =>
  `${media.id}-${path.parse(media.filename ?? '').name}`;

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

export function csvRows<T>(
  file: string,
  names: string[],
  parse: (cells: Record<string, string>) => T,
) {
  const [header, ...lines] = parseCsv(readFileSync(file, 'utf8'));
  return lines
    .filter((line) => line.some((cell) => cell.trim()))
    .map((line) =>
      parse(
        Object.fromEntries(
          names.map((name) => [name, line[header.indexOf(name)] ?? '']),
        ),
      ),
    );
}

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
