import sharp from 'sharp';

import { productBox, withoutStrays } from '@/lib/photo-white';

// A product cut out of its photo on white, for a shelf of another colour (task photo-cutouts). The
// photos are on pure white already (photo-white), so no model is needed: the background is what the
// white of the frame reaches, and the rest of this file is about its edge. The script is
// src/db/photo-cutouts.ts.

type Rgb = Uint8Array;

// How light a pixel must be for the background to pass through it, the strictest first. A white pack
// on white is held by an outline a few tones darker than the paper: a lower threshold leaks into it.
const THRESHOLDS = [254, 252, 249, 245, 239, 231];

// Walks from the pixels of `stack` to each neighbour `enter` lets it into; `enter` marks what it has seen.
function spread(
  stack: number[],
  width: number,
  height: number,
  enter: (p: number) => boolean,
) {
  const last = width * (height - 1);
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % width;
    if (x > 0 && enter(p - 1)) stack.push(p - 1);
    if (x < width - 1 && enter(p + 1)) stack.push(p + 1);
    if (p >= width && enter(p - width)) stack.push(p - width);
    if (p < last && enter(p + width)) stack.push(p + width);
  }
}

// Whether the square of `reach` pixels about each pixel is all in the mask (`every`) or touches it.
function square(
  mask: Uint8Array,
  width: number,
  height: number,
  reach: number,
  every: boolean,
) {
  const pass = (
    src: Uint8Array,
    length: number,
    lines: number,
    at: (line: number, k: number) => number,
  ) => {
    const out = new Uint8Array(src.length);
    const sums = new Int32Array(length + 1);
    for (let line = 0; line < lines; line++) {
      for (let k = 0; k < length; k++) sums[k + 1] = sums[k] + src[at(line, k)];
      for (let k = 0; k < length; k++) {
        const from = Math.max(0, k - reach);
        const to = Math.min(length, k + reach + 1);
        const sum = sums[to] - sums[from];
        out[at(line, k)] = (every ? sum === to - from : sum > 0) ? 1 : 0;
      }
    }
    return out;
  };
  const rows = pass(mask, width, height, (y, x) => y * width + x);
  return pass(rows, height, width, (x, y) => y * width + x);
}

// White or light grey: a white pack, or a shadow on the paper.
const isPale = (light: Uint8Array, tint: Uint8Array, p: number) =>
  light[p] > 205 && tint[p] < 14;

// The product's mask (1 where it is) on a photo whose paper is `colour` (photo-white's `paper`).
// `threshold` is the developer's own for a photo the script's choice did not suit.
export function silhouette(
  rgb: Rgb,
  width: number,
  height: number,
  colour: number[],
  threshold?: number,
) {
  const n = width * height;
  // The darkest channel once the paper is brought to white, and how far the channels are apart.
  const light = new Uint8Array(n);
  const tint = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const r = Math.min(255, (rgb[p * 3] * 255) / colour[0]);
    const g = Math.min(255, (rgb[p * 3 + 1] * 255) / colour[1]);
    const b = Math.min(255, (rgb[p * 3 + 2] * 255) / colour[2]);
    light[p] = Math.min(r, g, b);
    tint[p] = Math.max(r, g, b) - light[p];
  }

  // One flood from the frame, let further at each threshold; the pixels it waits at are the outline.
  const outside = new Uint8Array(n);
  const seen = new Uint8Array(n);
  let waiting: number[] = [];
  for (let p = 0; p < n; p++) {
    const x = p % width;
    if (x && x < width - 1 && p >= width && p < n - width) continue;
    seen[p] = 1;
    waiting.push(p);
  }
  let best: { mask: Uint8Array; outline: number } | undefined;
  let whole = 0;
  let base = 0;
  for (const step of threshold ? [threshold] : THRESHOLDS) {
    const held: number[] = [];
    const enter = (p: number) => {
      if (outside[p] || (seen[p] && light[p] < step)) return false;
      if (light[p] >= step) return Boolean((outside[p] = 1));
      seen[p] = 1;
      held.push(p);
      return false;
    };
    spread(
      waiting.filter((p) => {
        if (light[p] >= step) return (outside[p] = 1);
        held.push(p);
        return false;
      }),
      width,
      height,
      enter,
    );
    waiting = held;
    const mask = outside.map((value) => 1 - value);
    if (!best) {
      const box = productBox(
        mask.map((value) => value * 255),
        width,
        height,
      );
      if (!box) return null;
      base = Math.round(box.top + box.height * 0.75) * width;
    }
    let above = 0;
    for (let p = 0; p < base; p++) above += mask[p];
    whole ||= above;
    // A lower threshold is worth it only when it makes the outline clearly shorter — a shadow or a
    // reflection goes — and takes nothing off the product above its foot, where shadows lie.
    if (
      !best ||
      (waiting.length < best.outline * 0.95 && above >= whole * 0.97)
    )
      best = { mask, outline: waiting.length };
  }
  const { mask } = best!;
  withoutShadows(mask, light, tint, width, height);
  return withoutTeeth(
    withoutNotches(
      withoutStrays(mask, width, height),
      light,
      tint,
      width,
      height,
    ),
    light,
    width,
    height,
  );
}

// Off the mask, in place: the soft shadow along the side of a coloured product, and the shadow on the
// ground beside any product's foot.
function withoutShadows(
  mask: Uint8Array,
  light: Uint8Array,
  tint: Uint8Array,
  width: number,
  height: number,
) {
  const n = width * height;
  const pale = new Uint8Array(n);
  let size = 0;
  let palest = 0;
  for (let p = 0; p < n; p++) {
    if (!mask[p]) continue;
    size++;
    if (isPale(light, tint, p)) {
      pale[p] = 1;
      palest++;
    }
  }
  // On a product that is not white itself, a pale strip between it and the background is a shadow; a
  // wide pale part, its white cap, is not. On a white product nothing tells the two apart.
  if (palest < size * 0.35) {
    const reach = Math.max(2, Math.round(Math.min(width, height) * 0.009));
    const wide = square(
      square(pale, width, height, reach, true),
      width,
      height,
      reach,
      false,
    );
    const background: number[] = [];
    for (let p = 0; p < n; p++) if (!mask[p]) background.push(p);
    spread(background, width, height, (p) => {
      if (!mask[p] || !pale[p] || wide[p]) return false;
      mask[p] = 0;
      return true;
    });
  }
  // Beside the foot: grey, in the lowest 14% of the product and outside its columns just above that.
  const box = productBox(
    mask.map((value) => value * 255),
    width,
    height,
  );
  if (!box) return;
  const foot = box.top + Math.round(box.height * 0.86);
  let left = width;
  let right = -1;
  for (let y = foot - Math.ceil(box.height * 0.04); y < foot; y++)
    for (let x = 0; x < width; x++)
      if (mask[y * width + x]) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  const margin = Math.round(width * 0.004);
  for (let y = foot; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (
        (x < left - margin || x > right + margin) &&
        light[p] > 120 &&
        tint[p] < 22
      )
        mask[p] = 0;
    }
}

// The mask with the bays filled that the background bit into a white pack where its edge is as white
// as the paper. Each piece is closed by itself, so the gap between a box and its tube stays open, and
// a bay in something coloured is the paper itself, seen through a swatch.
function withoutNotches(
  mask: Uint8Array,
  light: Uint8Array,
  tint: Uint8Array,
  width: number,
  height: number,
) {
  const n = width * height;
  const reach = Math.max(2, Math.round(Math.min(width, height) * 0.02));
  const out = mask.slice();
  const seen = new Uint8Array(n);
  for (let start = 0; start < n; start++) {
    if (!mask[start] || seen[start]) continue;
    const pixels = [start];
    seen[start] = 1;
    spread([start], width, height, (p) => {
      if (!mask[p] || seen[p]) return false;
      pixels.push(p);
      return Boolean((seen[p] = 1));
    });
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (const p of pixels) {
      left = Math.min(left, p % width);
      right = Math.max(right, p % width);
      top = Math.min(top, Math.floor(p / width));
      bottom = Math.max(bottom, Math.floor(p / width));
    }
    // Room about the piece for what grows and a pixel of paper past it: `square` takes what lies beyond
    // its box for more of the same.
    const room = reach + 1;
    const w = right - left + 1 + room * 2;
    const h = bottom - top + 1 + room * 2;
    const piece = new Uint8Array(w * h);
    for (const p of pixels)
      piece[
        (Math.floor(p / width) - top + room) * w + (p % width) - left + room
      ] = 1;
    const closed = square(square(piece, w, h, reach, false), w, h, reach, true);
    const outer = (q: number) =>
      (Math.floor(q / w) + top - room) * width + (q % w) + left - room;
    for (let from = 0; from < w * h; from++) {
      if (!closed[from] || piece[from]) continue;
      const bay = [from];
      let white = 0;
      let coloured = 0;
      closed[from] = 0;
      spread([from], w, h, (q) => {
        if (piece[q]) {
          const p = outer(q);
          // White, silver or tinted white, as packs are; not a swatch and not a dark box.
          if (light[p] > 150 && tint[p] < 20) white++;
          else coloured++;
          return false;
        }
        if (!closed[q]) return false;
        closed[q] = 0;
        bay.push(q);
        return true;
      });
      if (white > coloured) for (const q of bay) out[outer(q)] = 1;
    }
  }
  return out;
}

// The mask without the thin white bits left standing on its outline: paper the flood went around.
function withoutTeeth(
  mask: Uint8Array,
  light: Uint8Array,
  width: number,
  height: number,
) {
  const reach = Math.max(1, Math.round(Math.min(width, height) * 0.01));
  const core = square(
    square(mask, width, height, reach, true),
    width,
    height,
    reach,
    false,
  );
  return mask.map((value, p) =>
    value && !core[p] && light[p] > 235 ? 0 : value,
  );
}

// The product as a WebP with a transparent background, cropped to it. The outline is smoothed and
// feathered by about a pixel, and at the edge, where the photo mixed the product with its white, the
// colour is carried out from inside the product: on a dark shelf nothing white is left around it.
export async function cutout(
  rgb: Rgb,
  mask: Uint8Array,
  width: number,
  height: number,
) {
  const n = width * height;
  const one = { raw: { width, height, channels: 1 as const } };
  const sigma = Math.max(1.2, Math.min(width, height) / 800);
  const blurred = (grey: Uint8Array, by: number) =>
    sharp(grey, one).blur(by).toColourspace('b-w').raw().toBuffer();
  const smooth = (
    await blurred(
      mask.map((value) => value * 255),
      sigma * 1.6,
    )
  ).map((value) => (value > 150 ? 255 : 0));
  const [soft, deep] = await Promise.all([
    blurred(smooth, sigma * 0.8),
    blurred(smooth, sigma * 2),
  ]);
  const inside = new Uint8Array(n);
  const colours = new Uint8Array(n * 3);
  for (let p = 0; p < n; p++)
    if (deep[p] > 235) {
      inside[p] = 255;
      colours.set(rgb.subarray(p * 3, p * 3 + 3), p * 3);
    }
  const [weight, carried] = await Promise.all([
    blurred(inside, sigma * 2.2),
    sharp(colours, { raw: { width, height, channels: 3 } })
      .blur(sigma * 2.2)
      .raw()
      .toBuffer(),
  ]);
  const rgba = new Uint8Array(n * 4);
  const alpha = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    alpha[p] = Math.max(0, Math.min(255, (soft[p] - 120) * 2));
    const edge = !inside[p] && weight[p] > 2;
    for (let c = 0; c < 3; c++)
      rgba[p * 4 + c] = edge
        ? Math.min(255, (carried[p * 3 + c] * 255) / weight[p])
        : rgb[p * 3 + c];
    rgba[p * 4 + 3] = alpha[p];
  }
  const box = productBox(alpha, width, height);
  if (!box) return null;
  return sharp(rgba, { raw: { width, height, channels: 4 } })
    .extract(box)
    .webp({ quality: 90 })
    .toBuffer();
}
