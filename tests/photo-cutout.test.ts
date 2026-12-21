import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { dropStaleCutout, Media } from '@/collections/media';
import { cutout, silhouette } from '@/lib/photo-cutout';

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
  it('leave the list of «Фото» without the cut-out', () => {
    expect(Media.admin!.baseFilter!({} as never)).toEqual({
      filename: { not_like: '%-cutout-%' },
    });
  });
});
