import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';

import sharp from 'sharp';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { z } from 'zod';

import { dropStaleCutout, Media as MediaCollection } from '@/collections/media';
import {
  csvRows,
  cutoutSlug,
  galleryPhotos,
  stem,
  writeCsv,
} from '@/db/photo-files';
import { cutout, productMask, silhouette } from '@/lib/photo-cutout';
import type { Media } from '@/payload-types';

// The wait for the storage: it ends only where a test says so.
vi.mock('node:timers/promises', () => {
  const wait = vi.fn(() => new Promise(() => {}));
  return { setTimeout: wait, default: { setTimeout: wait } };
});

const W = 200;
const H = 240;
const white = [255, 255, 255];

type Rect = { x: number; y: number; w: number; h: number; rgb: number[] };

// A photo of W × H on white paper, with rectangles painted over it.
function photo(...rects: Rect[]) {
  const rgb = new Uint8Array(W * H * 3).fill(255);
  for (const { x, y, w, h, rgb: colour } of rects)
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) rgb.set(colour, (yy * W + xx) * 3);
  return rgb;
}

const pack = (rgb: number[]): Rect => ({ x: 60, y: 40, w: 80, h: 160, rgb });
const mask = (rgb: Uint8Array, threshold?: number) =>
  silhouette(rgb, W, H, white, threshold)!;
const at = (values: Uint8Array, x: number, y: number) => values[y * W + x];

describe('silhouette', () => {
  it('keeps a white pack whole inside its faint outline', () => {
    const cut = mask(
      photo(pack([246, 246, 246]), {
        x: 62,
        y: 42,
        w: 76,
        h: 156,
        rgb: white,
      }),
    );
    expect([at(cut, 100, 100), at(cut, 61, 41), at(cut, 30, 100)]).toEqual([
      1, 1, 0,
    ]);
  });

  it('fills the bay where a white pack has no outline', () => {
    const cut = mask(
      photo(pack([240, 240, 240]), {
        x: 60,
        y: 100,
        w: 30,
        h: 5,
        rgb: white,
      }),
    );
    expect(at(cut, 70, 102)).toBe(1);
  });

  it('leaves the paper between two strokes of a coloured product', () => {
    const cut = mask(
      photo(pack([190, 40, 60]), { x: 60, y: 100, w: 30, h: 5, rgb: white }),
    );
    expect([at(cut, 70, 102), at(cut, 70, 90)]).toEqual([0, 1]);
  });

  it('leaves open the gap between a box and its tube', () => {
    const cut = mask(
      photo(
        { x: 40, y: 40, w: 50, h: 160, rgb: [235, 235, 235] },
        { x: 93, y: 40, w: 50, h: 160, rgb: [235, 235, 235] },
      ),
    );
    expect([at(cut, 80, 100), at(cut, 91, 100), at(cut, 100, 100)]).toEqual([
      1, 0, 1,
    ]);
  });

  it('drops the shadow beside the foot, not the product', () => {
    const cut = mask(
      photo(pack([40, 90, 160]), {
        x: 140,
        y: 190,
        w: 40,
        h: 10,
        rgb: [200, 200, 200],
      }),
    );
    expect([at(cut, 160, 195), at(cut, 130, 195)]).toEqual([0, 1]);
  });

  it("takes the developer's threshold for a photo of its own", () => {
    const grey = photo(pack([240, 240, 240]), {
      x: 80,
      y: 60,
      w: 40,
      h: 100,
      rgb: [20, 20, 20],
    });
    expect([at(mask(grey), 65, 100), at(mask(grey, 235), 65, 100)]).toEqual([
      1, 0,
    ]);
  });

  it('is nothing on a photo with nothing on it', () => {
    expect(silhouette(photo(), W, H, white)).toBeNull();
  });
});

describe('productMask', () => {
  // What Vision gives: a grey picture of the photo's product, of any width.
  const shape = (width: number, ...rects: Rect[]) =>
    sharp(photo(...rects), { raw: { width: W, height: H, channels: 3 } })
      .negate()
      .resize(width)
      .toColourspace('b-w')
      .png()
      .toBuffer();
  const black = [0, 0, 0];
  const byShape = async (
    rgb: Uint8Array,
    colour: number[] | null,
    ...rects: Rect[]
  ) => {
    const found = await shape(W / 2, ...rects);
    return (await productMask(rgb, W, H, colour, () => found))!;
  };

  it('goes by the shape where the white tells nothing apart', async () => {
    const cut = await byShape(photo(), white, pack(black));
    expect([at(cut, 100, 100), at(cut, 64, 100), at(cut, 55, 100)]).toEqual([
      1, 1, 0,
    ]);
  });

  it('is smooth where the shape is jagged', async () => {
    const tooth = { x: 140, y: 100, w: 4, h: 1, rgb: black };
    const jagged = await shape(W, pack(black), tooth);
    const cut = await productMask(photo(), W, H, white, () => jagged);
    expect([at(cut!, 142, 100), at(cut!, 138, 100)]).toEqual([0, 1]);
  });

  it("goes by the white for a photo with the developer's threshold", async () => {
    const rgb = photo(pack([240, 240, 240]));
    const never = () => {
      throw new Error('asked');
    };
    expect(await productMask(rgb, W, H, white, never, 245)).toEqual(
      mask(rgb, 245),
    );
  });

  it('goes by the white where no shape is found', async () => {
    const rgb = photo(pack([40, 90, 160]));
    expect(await productMask(rgb, W, H, null, () => null)).toBeNull();
    expect(await productMask(rgb, W, H, white, () => null)).toEqual(mask(rgb));
    expect(await productMask(photo(), W, H, white, () => null)).toBeNull();
  });

  // The white's mask in its place would pass for the shape's on the sheet.
  it('fails when the shape could not be looked for', async () => {
    const broken = () => {
      throw new Error('no swift');
    };
    await expect(
      productMask(photo(pack([40, 90, 160])), W, H, white, broken),
    ).rejects.toThrow('no swift');
  });

  it("drops the floor's shadow on white, and nothing on another ground", async () => {
    const strip = { x: 140, y: 180, w: 50, h: 20, rgb: [200, 200, 200] };
    const ground = { x: 0, y: 0, w: W, h: H, rgb: [150, 180, 220] };
    const product = pack([40, 90, 160]);
    const both = [pack(black), { ...strip, rgb: black }];
    const onWhite = await byShape(photo(product, strip), white, ...both);
    const onBlue = await byShape(photo(ground, product, strip), null, ...both);
    expect([at(onWhite, 170, 190), at(onWhite, 130, 190)]).toEqual([0, 1]);
    expect(at(onBlue, 170, 190)).toBe(1);
  });
});

describe('cutout', () => {
  it('is the product alone, cropped, with no white left on a dark edge', async () => {
    // The photo's own edge: a pixel of the product mixed with the paper.
    const rgb = photo(pack([130, 140, 160]), {
      x: 61,
      y: 41,
      w: 78,
      h: 158,
      rgb: [10, 30, 70],
    });
    const file = await cutout(rgb, mask(rgb), W, H);
    const { data, info } = await sharp(file!)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info.channels).toBe(4);
    expect(Math.abs(info.width - 80)).toBeLessThanOrEqual(4);
    expect(Math.abs(info.height - 160)).toBeLessThanOrEqual(4);
    let lightest = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3] > 40) lightest = Math.max(lightest, data[i]);
    expect(lightest).toBeLessThan(60);
    expect(data[3]).toBeLessThan(128);
  });
});

describe('a photo and its cut-out', () => {
  const save = (data: object, originalDoc?: object, file?: object) =>
    dropStaleCutout({ data, originalDoc, req: { file } } as never) as {
      cutout?: unknown;
    };
  const before = { filename: 'serum.jpg', cutout: 7 };
  const file = { name: 'serum.jpg' };

  // Payload keeps the name of a photo it crops.
  it('part when the photo is cropped or replaced', () => {
    expect(save({ filename: 'serum.jpg' }, before, file).cutout).toBeNull();
    expect(
      save({ filename: 'serum-1.jpg', cutout: { id: 7 } }, before, file).cutout,
    ).toBeNull();
  });

  it('stay together on any other save', () => {
    expect(save({ filename: 'serum.jpg', cutout: 7 }, before).cutout).toBe(7);
    expect(save({ alt: 'Сироватка' }, before)).not.toHaveProperty('cutout');
  });

  // The storage plugin's own second save gives the photo Blob's name, with no file.
  it('stay together when the new photo comes with its own', () => {
    const saved = save({ filename: 'serum.jpg', cutout: 8 }, before, file);
    expect(saved.cutout).toBe(8);
    expect(
      save({ filename: 'serum-Ab1.jpg' }, { ...before, cutout: 8 }),
    ).not.toHaveProperty('cutout');
    expect(save({ cutout: 7 }, undefined, file).cutout).toBe(7);
  });

  // Payload adds the wildcards to `like` alone: a bare name in `not_like` hides nothing.
  it("leave the list of «Фото» without the script's cut-outs and the owner's own", async () => {
    const list = (docs: object[]) =>
      MediaCollection.admin!.baseFilter!({
        req: { payload: { find: async () => ({ docs }) } },
      } as never);
    const scripts = { filename: { not_like: '%-cutout-%' } };
    expect(await list([])).toEqual({ and: [scripts] });
    expect(
      await list([
        { id: 1, cutout: 9 },
        { id: 2, cutout: { id: 10 } },
      ]),
    ).toEqual({ and: [scripts, { id: { not_in: [9, 10] } }] });
  });
});

describe('a photo that came with no background', () => {
  // 300 × 340, a pack of 80 × 160 somewhere in it, with nothing in its upper right corner.
  const part = (width: number, height: number, top: number) => ({
    input: { create: { width, height, channels: 4, background: '#5a1e50' } },
    left: 60,
    top,
  });
  const canvas = (background: object) =>
    sharp({ create: { width: 300, height: 340, channels: 4, background } })
      .composite([part(40, 160, 40), part(80, 80, 120)] as never)
      .png()
      .toBuffer();
  const clear = () => canvas({ r: 0, g: 0, b: 0, alpha: 0 });
  // As Payload reads a file from a form: `tempFilePath` is there, and empty.
  const png = (data: Buffer, name = 'serum.png') => ({
    data,
    name,
    tempFilePath: '',
    mimetype: 'image/png',
  });
  type Sent = { file: { data: Buffer; name: string }; context: object };

  // Every hook of the photo's save, in its order.
  const save = async (
    file: object | undefined,
    data: object = { alt: 'Serum' },
    originalDoc?: object,
    create: Mock<(sent: Sent) => Promise<{ id: number }>> = vi.fn(async () => ({
      id: 31,
    })),
  ) => {
    const logger = { error: vi.fn() };
    const req = { file, locale: 'en', payload: { create, logger } };
    let saved = data as { cutout?: unknown };
    for (const hook of MediaCollection.hooks!.beforeChange!)
      saved = await hook({ data: saved, originalDoc, req } as never);
    return { saved, logger, sent: create.mock.calls.map(([sent]) => sent) };
  };

  it('is its own cut-out, cropped to the product', async () => {
    const { saved, sent } = await save(png(await clear()));
    expect(saved).toEqual({ alt: 'Serum', cutout: 31 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ locale: 'en', data: { alt: 'Serum' } });
    // Given the save's own `req`, Payload would put the cut-out's file into it.
    expect(sent[0]).not.toHaveProperty('req');
    const { data, info } = await sharp(sent[0].file.data)
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([80, 160, 4]);
    expect([data[3], data[79 * 4 + 3]]).toEqual([255, 0]);
  });

  // Half-clear plastic is the product; a shadow would lift the pack off the shelf.
  it('keeps a clear cap and leaves a faint shadow', async () => {
    const layer = (height: number, alpha: number, top: number) => ({
      input: {
        create: {
          width: 80,
          height,
          channels: 4,
          background: { r: 90, g: 30, b: 80, alpha },
        },
      },
      left: 60,
      top,
    });
    const photo = await sharp({
      create: {
        width: 300,
        height: 340,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        layer(50, 0.4, 40),
        layer(150, 1, 90),
        layer(30, 0.15, 240),
      ] as never)
      .png()
      .toBuffer();
    const { sent } = await save(png(photo));
    const { width, height } = await sharp(sent[0].file.data).metadata();
    expect([width, height]).toEqual([80, 200]);
  });

  // Payload keeps what the browser sent to Blob on the disk, and leaves `data` empty.
  it('is read from the disk after an upload in the browser', async () => {
    const tempFilePath = path.join(
      mkdtempSync(path.join(tmpdir(), 'clear-')),
      'photo',
    );
    writeFileSync(tempFilePath, await clear());
    const { saved } = await save({ ...png(Buffer.alloc(0)), tempFilePath });
    expect(saved.cutout).toBe(31);
  });

  it('gets a new cut-out when it is cropped or replaced', async () => {
    const before = { alt: 'Serum', cutout: 7 };
    const { saved, sent } = await save(
      png(await clear()),
      { cutout: 7 },
      before,
    );
    expect(saved.cutout).toBe(31);
    expect(sent[0]).toMatchObject({ data: { alt: 'Serum' } });
  });

  it('is not one with a ground, or with the round corners of a screenshot', async () => {
    const corners = Buffer.from(
      '<svg width="300" height="340"><rect width="300" height="340" rx="8" fill="#fff"/></svg>',
    );
    for (const photo of [
      await canvas({ r: 255, g: 255, b: 255, alpha: 1 }),
      await sharp(corners).png().toBuffer(),
      await sharp(await clear())
        .flatten({ background: '#fff' })
        .jpeg()
        .toBuffer(),
    ]) {
      const { saved, sent } = await save(png(photo));
      expect(saved).not.toHaveProperty('cutout');
      expect(sent).toEqual([]);
    }
  });

  it("leaves alone the owner's own cut-out, a logo in SVG and a save with no file", async () => {
    const file = png(await clear());
    const own = await save(file, { cutout: 8 }, { cutout: 7 });
    expect(own.saved.cutout).toBe(8);
    const logo = await save({ ...file, mimetype: 'image/svg+xml' });
    const text = await save(undefined, { alt: 'Serum' }, { cutout: null });
    expect([own.sent, logo.sent, text.sent]).toEqual([[], [], []]);
  });

  // Payload cuts a name at 255 bytes, and the tail tells the cut-out from a photo.
  it('makes no cut-out of a cut-out, however long the name, and `undo` passes it over', async () => {
    const data = await clear();
    const { sent } = await save(png(data, `${'сироватка-'.repeat(40)}.png`));
    const { name } = sent[0].file;
    expect(Buffer.byteLength(name)).toBeLessThan(255);
    expect(name).toMatch(/-cutout-auto\.webp$/);
    expect(cutoutSlug({ filename: name })).toBeUndefined();
    expect((await save(png(data, name))).sent).toEqual([]);
  });

  it('is saved all the same when the cut-out fails or the storage is silent', async () => {
    const file = png(await clear());
    const failed = vi.fn(async () => Promise.reject(new Error('Blob is down')));
    const silent = vi.fn(() => new Promise<never>(() => {}));
    const broken = await save(png(Buffer.from('no picture')));
    const refused = await save(file, undefined, undefined, failed);
    vi.mocked(setTimeout).mockResolvedValueOnce(null);
    const late = await save(file, undefined, undefined, silent);
    for (const { saved, logger } of [broken, refused, late]) {
      expect(saved).toEqual({ alt: 'Serum' });
      expect(logger.error).toHaveBeenCalledOnce();
    }
    expect(vi.mocked(setTimeout).mock.lastCall?.[0]).toBe(20_000);
  });
});

describe('the photos a script goes through', () => {
  it("are the storefront's first, then a draft's and an unpublished edit's", () => {
    const photos = galleryPhotos(
      [{ slug: 'serum', images: [1, 2] }],
      [
        { slug: 'serum', images: [3, 2] },
        { slug: 'draft', images: [{ id: 4 } as Media, 1] },
        { slug: 'bare', images: null },
      ],
      () => true,
    );
    expect([...photos]).toEqual([
      [1, { slug: 'serum', live: true, position: 1 }],
      [2, { slug: 'serum', live: true, position: 2 }],
      [3, { slug: 'serum', live: false, position: 1 }],
      [4, { slug: 'draft', live: false, position: 1 }],
    ]);
  });

  it('are those of the products asked for, a shared one too', () => {
    const both = [
      { slug: 'cream', images: [1, 2] },
      { slug: 'serum', images: [3, 2] },
    ];
    const photos = galleryPhotos(both, both, (slug) => slug === 'serum');
    expect([...photos.keys()]).toEqual([3, 2]);
    expect(photos.get(2)).toEqual({ slug: 'serum', live: true, position: 2 });
  });

  it('are cut again after a crop that kept the name', () => {
    const item = { id: 5, filename: 'serum.jpg', filesize: 100 } as Media;
    expect(stem({ ...item, filesize: 90 })).not.toBe(stem(item));
  });
});

describe('cutoutSlug', () => {
  const blob = 'nr130H7XLFoDR7Np4NtUp3CMP91vOH';

  it("knows the script's file, on the disk and in Blob", () => {
    for (const filename of [
      'serum-50-ml-cutout-c75ec3ba.webp',
      `serum-50-ml-cutout-c75ec3ba-${blob}.webp`,
    ])
      expect(cutoutSlug({ filename, _objectKey: null })).toBe('serum-50-ml');
  });

  it("leaves the owner's: uploaded again, cropped, or their own", () => {
    expect(
      cutoutSlug({
        filename: `serum-cutout-c75ec3ba-${blob}.webp`,
        _objectKey: '6f0c1a52-6a0e-4b7e-9d53-0d2f5b1f7c11',
      }),
    ).toBeUndefined();
    for (const filename of [
      `serum-cutout-c75ec3ba-${blob}-${blob}.webp`,
      'serum-cutout-c75ec3ba-retouchedfinal.webp',
      'serum-cutout-c75ec3ba-1.webp',
      'serum-cutout-c75ec3ba.png',
      'my-serum.png',
    ])
      expect(cutoutSlug({ filename })).toBeUndefined();
  });
});

describe("a script's table", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'csv-')), 'rows.csv');
  const schema = z.object({ slug: z.string(), skip: z.enum(['', 'так']) });

  it('comes back as written, separators and quotes in a cell included', () => {
    const status = 'не вирізано: "a;b"\nдалі';
    writeCsv(file, [
      ['slug', 'status', 'skip'],
      ['serum', status, 'так'],
    ]);
    expect(
      csvRows(
        file,
        ['slug', 'status', 'skip'],
        schema.extend({ status: z.string() }),
      ),
    ).toEqual([{ slug: 'serum', status, skip: 'так' }]);
  });

  it('names the row and the column of a wrong mark', () => {
    writeCsv(file, [
      ['slug', 'skip'],
      ['serum', 'yes'],
    ]);
    expect(() => csvRows(file, ['slug', 'skip'], schema)).toThrow(
      /^rows\.csv, serum: skip — /,
    );
  });
});
