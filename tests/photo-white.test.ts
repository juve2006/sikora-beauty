import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import {
  agreement,
  doubtful,
  FRAME,
  galleryWithSitePhoto,
  onWhite,
  paper,
  placement,
  PODIUM_PHOTO,
  podiumOf,
  PODIUMS,
  podiumTemplate,
  productAlpha,
  productBox,
  whitePhoto,
  withoutStrays,
} from '@/lib/photo-white';

const W = 60;
const H = 80;
const EDGE = 50;
const wall = [200, 204, 207];

type Rect = { x: number; y: number; w: number; h: number; rgb: number[] };

// A photo of W × H: the backdrop's colour everywhere, then rectangles painted over it.
function photo(...rects: Rect[]) {
  return paint(wall, rects);
}

function paint(background: number[], rects: Rect[]) {
  const rgb = new Uint8Array(W * H * 3);
  for (let p = 0; p < W * H; p++) rgb.set(background, p * 3);
  for (const { x, y, w, h, rgb: colour } of rects)
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) rgb.set(colour, (yy * W + xx) * 3);
  return rgb;
}

const below = (rgb: Uint8Array) => rgb.subarray(EDGE * W * 3);
const at = (alpha: Uint8Array, x: number, y: number) => alpha[y * W + x];
const everywhere = () => new Uint8Array(W * H).fill(255);

describe('podiumTemplate', () => {
  it('is the backdrop where the photos agree, whatever stands on it', () => {
    const photos = Array.from({ length: 10 }, (_, k) =>
      below(photo({ x: 4 + k * 5, y: EDGE, w: 5, h: 20, rgb: [40, 90, 160] })),
    );
    const { template, known } = podiumTemplate(photos, W, H - EDGE);
    for (const x of [6, 30, 52]) {
      const p = 10 * W + x;
      expect(known[p]).toBe(1);
      expect([...template.subarray(p * 3, p * 3 + 3)]).toEqual(wall);
    }
  });
});

describe('productAlpha', () => {
  const backdrop = () => {
    const { template, known } = podiumTemplate(
      Array.from({ length: 8 }, () => below(photo())),
      W,
      H - EDGE,
    );
    return { edge: EDGE, template, known };
  };

  it('keeps the product and takes the podium, its shadow and a speck away', () => {
    const rgb = photo(
      { x: 20, y: 10, w: 20, h: 50, rgb: [30, 60, 120] }, // the product, its foot below the edge
      { x: 40, y: 55, w: 10, h: 6, rgb: [140, 143, 145] }, // its shadow: the podium's hue, darker
      { x: 5, y: 70, w: 6, h: 6, rgb: [250, 20, 20] }, // something on the podium, not the product
    );
    // The model, as in spike 1, takes the whole podium for the product.
    const alpha = productAlpha(rgb, everywhere(), W, H, backdrop());
    expect(at(alpha, 30, 20)).toBe(255);
    expect(at(alpha, 30, 58)).toBe(255);
    expect(at(alpha, 45, 58)).toBe(0);
    expect(at(alpha, 8, 72)).toBe(0);
    expect(at(alpha, 30, 70)).toBe(0);
  });

  it('fills a white base the podium shows through', () => {
    const rgb = photo(
      { x: 20, y: 10, w: 20, h: 56, rgb: [30, 60, 120] },
      { x: 26, y: 52, w: 8, h: 6, rgb: wall },
    );
    const alpha = productAlpha(rgb, everywhere(), W, H, backdrop());
    expect(at(alpha, 30, 55)).toBe(255);
  });

  it('is the model alone on a photo without a podium', () => {
    const model = new Uint8Array(W * H);
    for (let y = 10; y < 70; y++)
      for (let x = 20; x < 40; x++) model[y * W + x] = 230;
    const alpha = productAlpha(photo(), model, W, H);
    expect(at(alpha, 30, 65)).toBe(230);
    expect(at(alpha, 10, 65)).toBe(0);
  });
});

describe('agreement', () => {
  it('knows a backdrop by its floor, whatever covers the wall', () => {
    const { template, known } = podiumTemplate(
      Array.from({ length: 8 }, () => below(photo())),
      W,
      H - EDGE,
    );
    const backdrop = { edge: EDGE, template, known };
    const covered = photo(
      { x: 0, y: 0, w: W, h: EDGE, rgb: [120, 120, 120] },
      { x: 20, y: 30, w: 20, h: 30, rgb: [30, 60, 120] },
    );
    expect(agreement(covered, W, backdrop)).toBeGreaterThan(0.8);
    expect(
      agreement(
        photo({ x: 0, y: EDGE, w: W, h: H - EDGE, rgb: [150, 150, 150] }),
        W,
        backdrop,
      ),
    ).toBe(0);
  });
});

describe('withoutStrays', () => {
  it('keeps a set and a cap, not a sticker or a mark under the product', () => {
    const mask = new Uint8Array(W * H);
    const put = (x: number, y: number, w: number, h: number) => {
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) mask[yy * W + xx] = 1;
    };
    put(20, 20, 20, 50); // the product
    put(44, 50, 8, 20); // another item of the set, on the same ground
    put(26, 12, 8, 6); // a cap above it
    put(50, 8, 8, 6); // a sticker beside its top
    put(22, 73, 16, 4); // a mark the photo carried under it
    const kept = withoutStrays(mask, W, H);
    expect([30, 48, 29].map((x, k) => kept[[40, 60, 14][k] * W + x])).toEqual([
      1, 1, 1,
    ]);
    expect(kept[10 * W + 53]).toBe(0);
    expect(kept[75 * W + 30]).toBe(0);
  });

  it('keeps a composition whole: three labels beside the product', () => {
    const mask = new Uint8Array(W * H);
    const put = (x: number, y: number, w: number, h: number) => {
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++) mask[yy * W + xx] = 1;
    };
    put(20, 20, 20, 50);
    for (const y of [10, 25, 40]) put(2, y, 10, 5);
    const kept = withoutStrays(mask, W, H);
    expect([12, 27, 42].map((y) => kept[y * W + 5])).toEqual([1, 1, 1]);
  });
});

describe('onWhite', () => {
  it('takes a photo on white as it is, its paper pure white, the sticker wiped', () => {
    const rgb = paint(
      [250, 250, 250],
      [
        { x: 20, y: 20, w: 20, h: 50, rgb: [30, 60, 120] },
        { x: 50, y: 8, w: 8, h: 6, rgb: [200, 40, 200] },
      ],
    );
    const colour = paper(rgb, W, H)!;
    expect(colour).toEqual([250, 250, 250]);
    expect(paper(photo(), W, H)).toBe(null);
    const cut = onWhite(rgb, W, H, colour);
    expect(cut.box).toEqual({ left: 20, top: 20, width: 20, height: 50 });
    expect(cut.alpha[10 * W + 53]).toBe(0);
    expect(cut.alpha[40 * W + 30]).toBe(255);
    expect([...cut.rgb.subarray(0, 3)]).toEqual([255, 255, 255]);
  });
});

describe('productBox', () => {
  it('passes over a stray pixel far from the product', () => {
    const alpha = new Uint8Array(W * H);
    for (let y = 10; y < 60; y++)
      for (let x = 20; x < 40; x++) alpha[y * W + x] = 255;
    alpha[5 * W + 2] = 255;
    expect(productBox(alpha, W, H)).toEqual({
      left: 20,
      top: 10,
      width: 20,
      height: 50,
    });
  });
});

describe('doubtful', () => {
  it('names a cut-out not to trust', () => {
    expect(doubtful(null, W, H)).toBe('товару не знайдено');
    expect(doubtful({ left: 1, top: 1, width: 58, height: 78 }, W, H)).toBe(
      'товар на весь кадр',
    );
    expect(doubtful({ left: 20, top: 0, width: 10, height: 30 }, W, H)).toBe(
      'товар торкається краю',
    );
    expect(doubtful({ left: 20, top: 10, width: 10, height: 30 }, W, H)).toBe(
      null,
    );
  });
});

describe('placement', () => {
  it('stands every product on the same line, within the zone', () => {
    for (const box of [
      { left: 0, top: 0, width: 400, height: 1200 },
      { left: 0, top: 0, width: 1200, height: 300 },
    ]) {
      const place = placement(box);
      expect(place.top + place.height).toBe(Math.round(FRAME.height * 0.81));
      expect(place.width).toBeLessThanOrEqual(FRAME.width * 0.62 + 1);
      expect(place.height).toBeLessThanOrEqual(FRAME.height * 0.64 + 1);
      expect(place.left * 2 + place.width).toBeCloseTo(FRAME.width, -1);
    }
  });

  it('enlarges a small product at most twice', () => {
    expect(placement({ left: 0, top: 0, width: 100, height: 100 }).width).toBe(
      200,
    );
  });
});

describe('whitePhoto', () => {
  it('is the frame on white with the product in it', async () => {
    const rgb = photo({ x: 20, y: 10, w: 20, h: 50, rgb: [30, 60, 120] });
    const alpha = new Uint8Array(W * H);
    for (let y = 10; y < 60; y++)
      for (let x = 20; x < 40; x++) alpha[y * W + x] = 255;
    const box = productBox(alpha, W, H)!;
    const { data, info } = await sharp(await whitePhoto(rgb, alpha, W, H, box))
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([FRAME.width, FRAME.height]);
    const pixel = (x: number, y: number) => [
      ...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3),
    ];
    expect(pixel(10, 10).every((value) => value > 250)).toBe(true);
    const place = placement(box);
    const middle = pixel(
      place.left + place.width / 2,
      place.top + place.height / 2,
    );
    expect(middle[2]).toBeGreaterThan(middle[0] + 50);
  });
});

describe('podiumOf', () => {
  it('knows a backdrop by its wall and floor, and only at its size', () => {
    const { width, height } = PODIUM_PHOTO;
    const [light] = PODIUMS;
    const rgb = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const patch = y > 1000 ? 2 : x < 700 ? 0 : 1;
        rgb.set(
          light.signature.slice(patch * 3, patch * 3 + 3),
          (y * width + x) * 3,
        );
      }
    expect(podiumOf(rgb, width, height)?.name).toBe(light.name);
    expect(podiumOf(rgb.fill(255), width, height)).toBe(null);
    expect(podiumOf(rgb, width, height - 1)).toBe(null);
  });
});

describe('galleryWithSitePhoto', () => {
  it('puts the site photo in place of the old first one', () => {
    expect(galleryWithSitePhoto(9, [1, 2, 3])).toEqual([9, 2, 3]);
    expect(galleryWithSitePhoto(9, [1])).toEqual([9]);
  });
});
