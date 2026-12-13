// npm run photo-white -- list [only=slug,slug] | write [only=…] | restore [only=…] — every product
// photo as the client's example has it: the product on white, no podium, in the same place of the
// card's frame (task photo-background, adr-20261212-photos-on-white). `list` cuts every photo out and
// writes a before/after sheet and photos.csv to .ai/runtime/photo-white/, nothing to the database;
// the developer looks the sheet through, may mark a photo to skip, and `write` puts the new photos on
// the products: published at once on a product already on the storefront, a draft on the rest.
// `restore` gives every product the gallery it had before the first `write`.
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { sql, type PostgresAdapter } from '@payloadcms/db-postgres';
import { getPayload, type Payload } from 'payload';
import sharp, { type OverlayOptions } from 'sharp';

import {
  agreement,
  doubtful,
  FRAME,
  galleryWithSitePhoto,
  onWhite,
  paper,
  PODIUM_PHOTO,
  podiumOf,
  PODIUMS,
  podiumTemplate,
  productAlpha,
  productBox,
  whitePhoto,
  type Backdrop,
} from '@/lib/photo-white';
import { parseCsv } from '@/lib/prices';
import { watermark } from '@/lib/watermark';
import { photoWhiteRestoreRow, photoWhiteRow } from '@/lib/validators';
import config from '@/payload.config';
import type { Media } from '@/payload-types';

import { photosReachBlob, unpublishedEdits } from './brand-pages';

const [command, ...options] = process.argv.slice(2);
const only = options
  .find((option) => option.startsWith('only='))
  ?.slice(5)
  .split(',');

const dir = path.resolve('.ai/runtime/photo-white');
const originals = path.join(dir, 'originals');
const out = path.join(dir, 'out');
// The model's masks, kept: a change to the rules after them reruns in minutes, not an hour (delete
// out/ to have every photo cut again).
const masks = path.join(dir, 'masks');
const listFile = path.join(dir, 'photos.csv');
const restoreFile = path.join(dir, 'restore.csv');
// Files kept between runs by the photo's id and its file name: the admin's crop keeps the id and
// gives the file a new name (adr-20261130-photo-crop-with-sharp).
const stem = (media: Media) =>
  `${media.id}-${path.parse(media.filename ?? '').name}`;
const outFile = (media: Media) => path.join(out, `${stem(media)}.jpg`);
for (const sub of [originals, out, masks]) mkdirSync(sub, { recursive: true });
const columns = [
  'slug',
  'live',
  'position',
  'media',
  'status',
  'gallery',
  'skip',
];

const idOf = (image: number | Media) =>
  typeof image === 'number' ? image : image.id;
// A file one of the scripts made for this product: brand-texts' photo from the brand's site, or this
// script's on white. Imported photos are named after the product's slug too, hence the whole prefix.
const madeFor = (
  media: Media | undefined,
  slug: string,
  kind: 'site' | 'white',
) => Boolean(media?.filename?.startsWith(`${slug}-${kind}-`));
const sameGallery = (a: number[], b: number[]) => a.join(' ') === b.join(' ');

// The model and its runtime are not the project's dependencies: about 450 MB of binaries that every CI
// job and Vercel build would unpack for a script one person runs now and then. They are installed
// beside this script's files, and the folder can go once the run is done.
type Tensor = {
  dims: number[];
  data: Uint8Array;
  sigmoid(): Tensor;
  mul(value: number): Tensor;
  to(type: 'uint8'): Tensor;
  [index: number]: Tensor;
};
type Transformers = {
  env: { cacheDir: string };
  RawImage: new (
    data: Uint8ClampedArray,
    width: number,
    height: number,
    channels: number,
  ) => unknown;
  AutoModel: {
    from_pretrained(
      id: string,
      options: { dtype: string },
    ): Promise<
      (inputs: { input_image: unknown }) => Promise<Record<string, Tensor>>
    >;
  };
  AutoProcessor: {
    from_pretrained(
      id: string,
    ): Promise<(image: unknown) => Promise<{ pixel_values: unknown }>>;
  };
};

async function segmenter() {
  const own = path.join(dir, 'node_modules', 'sharp');
  // The model's package brings a sharp of its own: two libvips in one process, which sharp warns can
  // crash. Without it the package finds the project's, up the tree.
  if (existsSync(own))
    throw new Error(
      `У ${dir} своя sharp поруч із проєктною: rm -rf ${own} ${path.join(dir, 'node_modules', '@img')}`,
    );
  let transformers: Transformers;
  try {
    transformers = createRequire(path.join(dir, 'package.json'))(
      '@huggingface/transformers',
    ) as Transformers;
  } catch {
    throw new Error(
      `Немає моделі: npm --prefix ${dir} install --ignore-scripts @huggingface/transformers@4.3.2, потім rm -rf ${own} ${path.join(dir, 'node_modules', '@img')}`,
    );
  }
  transformers.env.cacheDir = path.join(dir, 'models');
  // BiRefNet_lite, MIT; its fp16 weights are 115 MB, fetched from Hugging Face on the first run.
  const id = 'onnx-community/BiRefNet_lite-ONNX';
  const [model, processor] = await Promise.all([
    transformers.AutoModel.from_pretrained(id, { dtype: 'fp16' }),
    transformers.AutoProcessor.from_pretrained(id),
  ]);
  return async (rgb: Buffer, width: number, height: number) => {
    const { pixel_values } = await processor(
      new transformers.RawImage(new Uint8ClampedArray(rgb), width, height, 3),
    );
    const [logits] = Object.values(await model({ input_image: pixel_values }));
    const mask = logits[0].sigmoid().mul(255).to('uint8');
    const [, rows, cols] = mask.dims;
    return new Uint8Array(
      await sharp(Buffer.from(mask.data), {
        raw: { width: cols, height: rows, channels: 1 },
      })
        .resize(width, height, { fit: 'fill' })
        .extractChannel(0)
        .raw()
        .toBuffer(),
    );
  };
}

// A photo's file, kept for the next run: from Blob, or from the disk for a local database.
async function original(media: Media) {
  const file = path.join(
    originals,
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

const rgbOf = (file: string) =>
  sharp(file)
    .autoOrient()
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

// Each podium's backdrop, made once from every photo of its kind in the store and kept as PNGs.
async function backdrops(media: Media[]) {
  const found = new Map<string, Backdrop>();
  const width = PODIUM_PHOTO.width;
  const files = (name: string) => [
    path.join(dir, `backdrop-${name}.png`),
    path.join(dir, `backdrop-${name}-known.png`),
  ];
  const kept = async (name: string, edge: number) => {
    const [image, known] = files(name);
    if (!existsSync(image) || !existsSync(known)) return null;
    return {
      edge,
      template: new Uint8Array(
        await sharp(image).removeAlpha().raw().toBuffer(),
      ),
      known: new Uint8Array(
        await sharp(known).extractChannel(0).raw().toBuffer(),
      ),
    };
  };
  for (const podium of PODIUMS) {
    const backdrop = await kept(podium.name, podium.edge);
    if (backdrop) found.set(podium.name, backdrop);
  }
  if (found.size === PODIUMS.length) return found;
  const photos = new Map<string, Uint8Array[]>();
  for (const item of media.filter(
    (item) =>
      item.width === PODIUM_PHOTO.width && item.height === PODIUM_PHOTO.height,
  )) {
    try {
      const { data, info } = await rgbOf(await original(item));
      const podium = podiumOf(data, info.width, info.height);
      if (!podium || found.has(podium.name)) continue;
      const rows = photos.get(podium.name) ?? [];
      rows.push(Uint8Array.from(data.subarray(podium.edge * width * 3)));
      photos.set(podium.name, rows);
    } catch (error) {
      console.log(
        `фото ${item.id}: не прочитано — ${(error as Error).message}`,
      );
    }
  }
  for (const podium of PODIUMS.filter(({ name }) => !found.has(name))) {
    const rows = photos.get(podium.name) ?? [];
    if (rows.length < 8) {
      console.log(
        `підніжка ${podium.name}: лише ${rows.length} фото — без шаблону, такі фото буде пропущено`,
      );
      continue;
    }
    const height = PODIUM_PHOTO.height - podium.edge;
    const { template, known } = podiumTemplate(rows, width, height);
    const [image, knownFile] = files(podium.name);
    await sharp(template, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(image);
    await sharp(Buffer.from(known.map((value) => value * 255)), {
      raw: { width, height, channels: 1 },
    })
      .png()
      .toFile(knownFile);
    found.set(podium.name, { edge: podium.edge, template, known });
    console.log(`підніжка ${podium.name}: шаблон з ${rows.length} фото`);
  }
  return found;
}

// The product of a photo, ready for the frame. A photo of cosmetika's size is on one of their podiums
// (every one in the store is): its backdrop is the one its floor agrees with, and one that agrees
// with neither (a podium with their name on it) stays as it is, null. A photo already on white needs
// no model; any other is the model's.
async function cutOut(
  rgb: Buffer,
  width: number,
  height: number,
  known: Map<string, Backdrop>,
  mask: () => Promise<Uint8Array>,
) {
  const cut = async (backdrop?: Backdrop) => {
    const alpha = productAlpha(rgb, await mask(), width, height, backdrop);
    return { rgb, alpha, box: productBox(alpha, width, height) };
  };
  if (width === PODIUM_PHOTO.width && height === PODIUM_PHOTO.height) {
    const backdrop = [...known.values()].find(
      (backdrop) => agreement(rgb, width, backdrop) >= 0.6,
    );
    return backdrop ? cut(backdrop) : null;
  }
  const colour = paper(rgb, width, height);
  const white = colour && onWhite(rgb, width, height, colour);
  // A shadow or a grey gradient reaching the frame is not the product: the model then cuts it.
  return white && !doubtful(white.box, width, height) ? white : cut();
}

type Line = {
  slug: string;
  live: boolean;
  position: number;
  media: number;
  status: string;
  // The new photo, when there is one.
  file: string;
};

async function list() {
  const payload = await getPayload({ config });
  const media = (
    await payload.find({
      collection: 'media',
      pagination: false,
      depth: 0,
      locale: 'uk',
    })
  ).docs;
  // Without the Blob token the adapter is off and Payload reads a photo's url as its own
  // `/api/media/file/…`, which has no file here; the column keeps the public address the photo was
  // saved with, and `list`, which writes nothing, needs no token.
  const { rows } = await (
    payload.db as unknown as PostgresAdapter
  ).drizzle.execute<{
    id: number;
    url: string | null;
  }>(sql`select id, url from media`);
  const saved = new Map(rows.map(({ id, url }) => [Number(id), url]));
  for (const item of media) item.url = saved.get(item.id) || item.url;
  const byId = new Map(media.map((item) => [item.id, item]));
  let segment: Awaited<ReturnType<typeof segmenter>> | undefined;
  const maskOf = async (
    item: Media,
    rgb: Buffer,
    width: number,
    height: number,
  ) => {
    const file = path.join(masks, `${stem(item)}.png`);
    if (existsSync(file))
      return new Uint8Array(
        await sharp(file).extractChannel(0).raw().toBuffer(),
      );
    segment ??= await segmenter();
    const mask = await segment(rgb, width, height);
    await sharp(Buffer.from(mask), { raw: { width, height, channels: 1 } })
      .png()
      .toFile(file);
    return mask;
  };
  const known = await backdrops(media);
  const live = new Set(
    (
      await payload.find({
        collection: 'products',
        where: { _status: { equals: 'published' } },
        pagination: false,
        depth: 0,
      })
    ).docs.map(({ id }) => id),
  );
  const products = (
    await payload.find({
      collection: 'products',
      draft: true,
      pagination: false,
      depth: 0,
      locale: 'uk',
      sort: 'slug',
    })
  ).docs.flatMap((product) =>
    product.slug && (!only || only.includes(product.slug))
      ? [{ ...product, slug: product.slug }]
      : [],
  );

  const lines: Line[] = [];
  const galleries = new Map<string, number[]>();
  const sheet: {
    slug: string;
    live: boolean;
    before: number[];
    after: Line[];
  }[] = [];
  for (const product of products) {
    const images = (product.images ?? []).map(idOf);
    let gallery = images;
    if (
      images.length === 1 &&
      madeFor(byId.get(images[0]), product.slug, 'site')
    ) {
      const versions = await payload.findVersions({
        collection: 'products',
        where: { parent: { equals: product.id } },
        sort: '-updatedAt',
        pagination: false,
        depth: 0,
        locale: 'uk',
      });
      // The last gallery before brand-texts' photo: neither its photo nor this script's, which a
      // write and a restore leave among the versions.
      const before = versions.docs
        .map(({ version }) => (version.images ?? []).map(idOf))
        .find(
          (ids) =>
            ids.length > 0 &&
            ids.every(
              (id) =>
                !madeFor(byId.get(id), product.slug, 'site') &&
                !madeFor(byId.get(id), product.slug, 'white'),
            ),
        );
      if (before && before.length > 1)
        gallery = galleryWithSitePhoto(images[0], before);
    }
    const after: Line[] = [];
    for (const [k, id] of gallery.entries()) {
      const item = byId.get(id);
      let status = '';
      if (!item) status = 'фото немає в Media';
      else if (madeFor(item, product.slug, 'white')) status = 'вже на білому';
      else if (!existsSync(outFile(item)))
        try {
          const { data, info } = await rgbOf(await original(item));
          const { width, height } = info;
          const cut = await cutOut(data, width, height, known, () =>
            maskOf(item, data, width, height),
          );
          if (!cut) status = 'підніжка без шаблону';
          else {
            status = doubtful(cut.box, width, height) ?? '';
            if (!status && cut.box)
              writeFileSync(
                outFile(item),
                await whitePhoto(cut.rgb, cut.alpha, width, height, cut.box),
              );
          }
        } catch (error) {
          status = `не прочитано: ${(error as NodeJS.ErrnoException).code ?? (error as Error).message}`;
        }
      const line = {
        slug: product.slug,
        live: live.has(product.id),
        position: k + 1,
        media: id,
        status,
        file: !status && item ? outFile(item) : '',
      };
      lines.push(line);
      after.push(line);
      console.log(`${product.slug} ${k + 1}: ${status || 'на білому'}`);
    }
    sheet.push({
      slug: product.slug,
      live: live.has(product.id),
      before: images,
      after,
    });
    galleries.set(product.slug, images);
  }
  writeFileSync(
    listFile,
    '﻿' +
      [
        columns,
        ...lines.map((line) => [
          line.slug,
          line.live ? 'так' : 'ні',
          line.position,
          line.media,
          line.status,
          galleries.get(line.slug)!.join(' '),
          '',
        ]),
      ]
        .map((row) => row.join(';'))
        .join('\r\n') +
      '\r\n',
  );
  const pages = await sheets(sheet, byId);
  const ready = lines.filter((line) => !line.status).length;
  console.log(
    `photo-white: на білому ${ready} з ${lines.length} фото; аркуші ${pages} у ${dir}, список — photos.csv; щоб записати — write`,
  );
}

// Before and after, twelve products a page, every photo of each: the photos now, then the gallery as
// it would be, a photo the script will not write shown as it is under its reason. A live product is
// published with all of them, so none is left off the sheet.
async function sheets(
  products: { slug: string; live: boolean; before: number[]; after: Line[] }[],
  byId: Map<number, Media>,
) {
  const thumb = {
    width: 190,
    height: Math.round((190 * FRAME.height) / FRAME.width),
  };
  const label = 330;
  const rowHeight = thumb.height + 16;
  const escape = (text: string) =>
    text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`);
  const text = (lines: string[], w: number, h: number, colour = '#e9e4da') =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${lines
          .map(
            (line, k) =>
              `<text x="6" y="${22 + k * 20}" font-family="Helvetica" font-size="15" fill="${colour}">${escape(line)}</text>`,
          )
          .join('')}</svg>`,
      ),
    )
      .png()
      .toBuffer();
  const picture = async (id: number, file?: string) => {
    const item = byId.get(id);
    const source = file ?? (item ? await original(item) : null);
    // With the store's mark, as the card shows it.
    return source
      ? sharp(await watermark(readFileSync(source)))
          .resize(thumb.width, thumb.height, {
            fit: 'contain',
            background: '#ffffff',
          })
          .png()
          .toBuffer()
      : null;
  };
  let page = 0;
  for (let start = 0; start < products.length; start += 12) {
    const chunk = products.slice(start, start + 12);
    const per = Math.max(
      1,
      ...chunk.flatMap(({ before, after }) => [before.length, after.length]),
    );
    const width = label + 2 * per * (thumb.width + 8) + 40;
    const layers: OverlayOptions[] = [];
    for (const [k, product] of chunk.entries()) {
      const top = 10 + k * rowHeight;
      const name = product.slug.match(/.{1,38}/g) ?? [product.slug];
      layers.push({
        input: await text(
          [...name.slice(0, 4), product.live ? 'на вітрині' : 'чернетка'],
          label,
          thumb.height,
        ),
        left: 10,
        top,
      });
      for (const [n, id] of product.before.entries()) {
        const input = await picture(id).catch(() => null);
        if (input)
          layers.push({ input, left: label + n * (thumb.width + 8), top });
      }
      for (const [n, line] of product.after.entries()) {
        const left = label + (per + n) * (thumb.width + 8) + 32;
        const ready = Boolean(line.file) && existsSync(line.file);
        const input = await picture(
          line.media,
          ready ? line.file : undefined,
        ).catch(() => null);
        if (input) layers.push({ input, left, top });
        if (!ready)
          layers.push({
            input: await text([line.status], thumb.width, 40, '#e0505a'),
            left,
            top: top + thumb.height - 40,
          });
      }
    }
    page++;
    await sharp({
      create: {
        width,
        height: 20 + chunk.length * rowHeight,
        channels: 3,
        background: '#1b1d1a',
      },
    })
      .composite(layers)
      .jpeg({ quality: 80 })
      .toFile(path.join(dir, `sheet-${String(page).padStart(2, '0')}.jpg`));
  }
  return page;
}

function csvRows<T>(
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

async function latestOf(payload: Payload, slug: string) {
  const [product] = (
    await payload.find({
      collection: 'products',
      where: { slug: { equals: slug } },
      draft: true,
      limit: 1,
      depth: 0,
      locale: 'uk',
    })
  ).docs;
  const published = await payload.count({
    collection: 'products',
    where: { slug: { equals: slug }, _status: { equals: 'published' } },
  });
  return product ? { product, live: published.totalDocs > 0 } : null;
}

// The new gallery on the product: published when it is on the storefront and its latest version holds
// nobody's unpublished edit, which publishing would carry out with it; a draft otherwise.
async function putGallery(
  payload: Payload,
  slug: string,
  id: number,
  live: boolean,
  images: number[],
) {
  const others = live ? await unpublishedEdits(payload, slug) : [];
  const publish = live && !others.length;
  await payload.update({
    collection: 'products',
    id,
    locale: 'uk',
    depth: 0,
    draft: !publish,
    data: publish ? { images, _status: 'published' } : { images },
    context: { disableRevalidate: true },
  });
  return publish
    ? 'на сайт'
    : live
      ? `у чернетку — на вітрині чужа неопублікована правка (${others.join(', ')})`
      : 'у чернетку';
}

async function writePhotos() {
  if (!existsSync(listFile))
    throw new Error('Немає photos.csv: спершу npm run photo-white -- list');
  photosReachBlob();
  const rows = csvRows(listFile, columns, (cells) => {
    const row = photoWhiteRow.safeParse(cells);
    if (!row.success)
      throw new Error(
        `photos.csv, ${cells.slug}: ${row.error.issues.map(({ path, message }) => `${path.join('.')} — ${message}`).join('; ')}`,
      );
    return row.data;
  });
  const payload = await getPayload({ config });
  const slugs = [...new Set(rows.map(({ slug }) => slug))].filter(
    (slug) => !only || only.includes(slug),
  );
  let count = 0;
  for (const slug of slugs) {
    const found = await latestOf(payload, slug);
    if (!found) {
      console.log(`${slug}: товару немає`);
      continue;
    }
    const { product, live } = found;
    const current = (product.images ?? []).map(idOf);
    const own = rows
      .filter((row) => row.slug === slug)
      .sort((a, b) => a.position - b.position);
    // Written already, or changed by someone since `list`: what `list` showed is not what would go.
    if (!sameGallery(current, own[0].gallery)) {
      console.log(
        `${slug}: галерея вже не та, що бачив list (записано раніше або змінено) — пропущено; list ще раз`,
      );
      continue;
    }
    const images: number[] = [];
    const created: number[] = [];
    let placed = false;
    let record = '';
    try {
      const photos = await payload.find({
        collection: 'media',
        where: { id: { in: own.map(({ media }) => media) } },
        pagination: false,
        depth: 0,
      });
      const byId = new Map(photos.docs.map((item) => [item.id, item]));
      for (const row of own) {
        const item = byId.get(row.media);
        const file = item ? outFile(item) : '';
        // A photo cropped since `list` has a new name and no remade file: the sheet did not show it.
        if (!row.status && !row.skip && !existsSync(file))
          throw new Error(
            `фото ${row.media} змінилось після list — list ще раз`,
          );
        if (!row.status && !row.skip) {
          const data = readFileSync(file);
          const media = await payload.create({
            collection: 'media',
            locale: 'uk',
            data: { alt: product.name },
            file: {
              data,
              mimetype: 'image/jpeg',
              name: `${slug}-white-${crypto.randomUUID().slice(0, 8)}.jpg`,
              size: data.length,
            },
            context: { disableRevalidate: true },
          });
          created.push(media.id);
          images.push(media.id);
          // A photo of the old gallery the script could not remake does not come back with its podium.
        } else if (current.includes(row.media)) images.push(row.media);
      }
      if (!created.length) {
        console.log(`${slug}: без змін`);
        continue;
      }
      record = `${slug};${current.join(' ')};${images.join(' ')}\n`;
      const where = await putGallery(payload, slug, product.id, live, images);
      placed = true;
      appendFileSync(
        restoreFile,
        (existsSync(restoreFile) ? '' : 'slug;images;written\n') + record,
      );
      count++;
      console.log(`${slug}: ${where}, нових фото ${created.length}`);
    } catch (error) {
      // The new photos go with a failed write; once they are the product's gallery they stay.
      if (!placed)
        for (const id of created)
          await payload.delete({
            collection: 'media',
            id,
            context: { disableRevalidate: true },
          });
      console.log(
        placed
          ? `${slug}: записано, але restore.csv не дописано — додайте рядок ${record.trim()}: ${(error as Error).message}`
          : `${slug}: не записано — ${(error as Error).message}`,
      );
    }
  }
  console.log(
    `photo-white: записано товарів ${count}. Вітрина покаже нові фото після деплою або однієї публікації в адмінці.`,
  );
}

// Every product back to the gallery it had before photo-white's first write, if it still holds what the
// last write put there: a photo someone added or cropped since stays, and that product is named. The
// new photos stay in Media.
async function restore() {
  if (!existsSync(restoreFile))
    throw new Error('Немає restore.csv: photo-white ще нічого не записав');
  // Each product's writes and restores in order; they chain while each began from the gallery the one
  // before left.
  // A break means someone changed the gallery between two writes, and the first gallery would take
  // their photo away.
  const writes = new Map<
    string,
    { images: number[]; written: number[]; chained: boolean }
  >();
  for (const row of csvRows(
    restoreFile,
    ['slug', 'images', 'written'],
    (cells) => photoWhiteRestoreRow.parse(cells),
  )) {
    const before = writes.get(row.slug);
    writes.set(row.slug, {
      images: before?.images ?? row.images,
      written: row.written,
      chained:
        !before || (before.chained && sameGallery(row.images, before.written)),
    });
  }
  const payload = await getPayload({ config });
  for (const [slug, { images, written, chained }] of writes) {
    if (only && !only.includes(slug)) continue;
    let record = '';
    try {
      const found = await latestOf(payload, slug);
      if (!found) {
        console.log(`${slug}: товару немає`);
        continue;
      }
      const current = (found.product.images ?? []).map(idOf);
      if (sameGallery(current, images)) {
        console.log(`${slug}: вже повернуто`);
        continue;
      }
      if (!chained || !sameGallery(current, written)) {
        console.log(
          `${slug}: галерею змінили після write — не чіпаю; поверніть у «Версіях»`,
        );
        continue;
      }
      const where = await putGallery(
        payload,
        slug,
        found.product.id,
        found.live,
        images,
      );
      // A restore is a step of the chain too, so a later write and its restore still chain.
      record = `${slug};${current.join(' ')};${images.join(' ')}\n`;
      appendFileSync(restoreFile, record);
      console.log(`${slug}: повернуто, ${where}`);
    } catch (error) {
      console.log(
        record
          ? `${slug}: повернуто, але restore.csv не дописано — додайте рядок ${record.trim()}: ${(error as Error).message}`
          : `${slug}: не повернуто — ${(error as Error).message}`,
      );
    }
  }
}

const commands: Record<string, () => Promise<void>> = {
  list,
  write: writePhotos,
  restore,
};
if (!commands[command]) {
  console.error(
    'npm run photo-white -- list [only=slug,slug] | write [only=…] | restore [only=…]',
  );
  process.exit(1);
}
await commands[command]();
// Payload's database pool would keep the process waiting.
process.exit(0);
