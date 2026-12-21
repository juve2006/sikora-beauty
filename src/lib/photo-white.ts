import sharp from 'sharp';

// Every product photo as the client's example has it (task photo-background): the product on white,
// no podium, set in the same place of a frame of the card's proportions, 316 : 340, so the mark the
// storefront lays over it (src/lib/watermark.ts, 46.1% of the width, its middle at 90.75% of the
// height) lands under the product at the same size on every photo. The cut-out is the developer's
// script's (src/db/photo-white.ts); what is here reads pixels and nothing else.

export const FRAME = { width: 1580, height: 1700 };
// The zone the product is fitted to: at most 62% of the width and 64% of the height, its foot at 81%
// of the height, just above the mark, and never enlarged more than twice, so a small product stays
// small rather than blurred.
const ZONE = { width: 0.62, height: 0.64, foot: 0.81, enlarge: 2 };

// The two backdrops cosmetika.com.ua shot its products on, 1414 × 2000: on every photo of one kind the
// wall and the podium are the same picture, pixel for pixel. A segmentation model keeps the podium
// with the product (photo-background, spike 1), so below the podium's back edge the product is what
// differs from the backdrop. `signature` is the mean colour of three patches of wall and floor
// (`backdropSignature`); `edge`, the row of the podium's back edge.
export const PODIUM_PHOTO = { width: 1414, height: 2000 };
export const PODIUMS = [
  {
    name: 'light-rays',
    signature: [191, 194, 198, 223, 226, 229, 200, 204, 207],
    edge: 1440,
  },
  {
    name: 'dr-spiller',
    signature: [234, 234, 234, 242, 242, 242, 209, 209, 209],
    edge: 1595,
  },
] as const;
export type Podium = (typeof PODIUMS)[number];

type Rgb = Uint8Array;

export function backdropSignature(rgb: Rgb, width: number) {
  const patch = (x0: number, y0: number, x1: number, y1: number) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let y = y0; y < y1; y += 6)
      for (let x = x0; x < x1; x += 6) {
        const i = (y * width + x) * 3;
        for (let c = 0; c < 3; c++) sum[c] += rgb[i + c];
        n++;
      }
    return sum.map((value) => value / n);
  };
  return [
    ...patch(30, 150, 300, 500),
    ...patch(1150, 150, 1390, 500),
    ...patch(30, 1820, 300, 1980),
  ];
}

export function podiumOf(rgb: Rgb, width: number, height: number) {
  if (width !== PODIUM_PHOTO.width || height !== PODIUM_PHOTO.height)
    return null;
  const signature = backdropSignature(rgb, width);
  return (
    PODIUMS.find((podium) =>
      podium.signature.every((value, k) => Math.abs(value - signature[k]) < 4),
    ) ?? null
  );
}

// The backdrop below the podium's edge, from the photos of one kind (each its rows from the edge down):
// per pixel, the colour the most photos share within 12 (summed over the channels), if at least one in
// twenty does. A product covers a different place on each photo, so the backdrop is what they agree
// on; a pixel every product covers stays unknown, and there the model's word stands.
export function podiumTemplate(photos: Rgb[], width: number, rows: number) {
  const template = new Uint8Array(width * rows * 3);
  const known = new Uint8Array(width * rows);
  const n = photos.length;
  const need = Math.max(4, Math.round(n * 0.05));
  for (let p = 0; p < width * rows; p++) {
    const i = p * 3;
    let best = 0;
    for (let c = 0; c < Math.min(n, 24) && best <= n / 2; c++) {
      const [r, g, b] = [photos[c][i], photos[c][i + 1], photos[c][i + 2]];
      let count = 0;
      const sum = [0, 0, 0];
      for (const photo of photos)
        if (
          Math.abs(photo[i] - r) +
            Math.abs(photo[i + 1] - g) +
            Math.abs(photo[i + 2] - b) <=
          12
        ) {
          count++;
          for (let k = 0; k < 3; k++) sum[k] += photo[i + k];
        }
      if (count >= need && count > best) {
        best = count;
        for (let k = 0; k < 3; k++) template[i + k] = sum[k] / count;
        known[p] = 1;
      }
    }
  }
  return { template, known };
}

export type Backdrop = { edge: number; template: Rgb; known: Uint8Array };

// How much of a podium photo's floor is the backdrop: the share of its known pixels (every 7th) the
// photo matches within 16, summed over the channels. The signature's wall patches miss a photo whose
// product covers the wall or whose wall was lit apart; its floor still agrees. On Production's 197
// podium photos one of the kind agreed on 84% or more, one of the other kind on a quarter at most.
export function agreement(rgb: Rgb, width: number, backdrop: Backdrop) {
  let known = 0;
  let same = 0;
  for (let q = 0; q < backdrop.known.length; q += 7) {
    if (!backdrop.known[q]) continue;
    known++;
    const i = (backdrop.edge * width + q) * 3;
    let d = 0;
    for (let c = 0; c < 3; c++)
      d += Math.abs(rgb[i + c] - backdrop.template[q * 3 + c]);
    if (d <= 16) same++;
  }
  return known ? same / known : 0;
}

// The product's alpha: the model's (`alpha`, 0–255), and below a podium's edge only where the photo
// differs from the backdrop by more than 16 and is not a shadow on it (the backdrop's hue, darker), with
// specks opened away and the product's base kept within its columns at the edge, so the edge's line and
// the shadow's ends do not stay as streaks. Holes the product closes are filled (a white base on a white
// podium); only what joins the product above the edge stays.
export function productAlpha(
  rgb: Rgb,
  alpha: Uint8Array,
  width: number,
  height: number,
  backdrop?: Backdrop | null,
) {
  const solid = new Uint8Array(width * height);
  const edge = backdrop ? backdrop.edge : height;
  for (let p = 0; p < width * height; p++) {
    let keep = alpha[p] > 128;
    if (keep && backdrop && p >= edge * width) {
      const q = p - edge * width;
      if (backdrop.known[q]) {
        const i = p * 3;
        const t = q * 3;
        let d = 0;
        let lp = 1;
        let lt = 1;
        for (let c = 0; c < 3; c++) {
          d += Math.abs(rgb[i + c] - backdrop.template[t + c]);
          lp += rgb[i + c];
          lt += backdrop.template[t + c];
        }
        const ratio = lp / lt;
        const sameHue = [0, 1, 2].every(
          (c) =>
            Math.abs(rgb[i + c] / lp - backdrop.template[t + c] / lt) < 0.02,
        );
        keep = d > 16 && !(sameHue && ratio > 0.45 && ratio < 0.97);
      }
    }
    solid[p] = keep ? 1 : 0;
  }
  if (backdrop) {
    // An opening of radius 2 below the edge: specks of noise go, the product's body does not.
    const pass = (src: Uint8Array, all: boolean) => {
      const out = new Uint8Array(src);
      for (let y = edge; y < height; y++)
        for (let x = 0; x < width; x++) {
          let every = 1;
          let some = 0;
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) {
              const yy = Math.min(height - 1, Math.max(0, y + dy));
              const xx = Math.min(width - 1, Math.max(0, x + dx));
              if (src[yy * width + xx]) some = 1;
              else every = 0;
            }
          out[y * width + x] = all ? every : some;
        }
      return out;
    };
    solid.set(pass(pass(solid, true), false));
    // The base within the product's columns just above the edge, 2% wider.
    const { left, right } = columnsOf(solid, width, edge - 12, edge);
    const margin = Math.round(width * 0.02);
    for (let y = edge; y < height; y++)
      for (let x = 0; x < width; x++)
        if (x < left - margin || x > right + margin) solid[y * width + x] = 0;
  }
  const flood = (seeds: number[], passable: (p: number) => boolean) => {
    const seen = new Uint8Array(width * height);
    const enter = (p: number) =>
      !seen[p] && passable(p) && Boolean((seen[p] = 1));
    spread(seeds.filter(enter), width, height, enter);
    return seen;
  };
  const border: number[] = [];
  for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++)
    border.push(y * width, y * width + width - 1);
  const outside = flood(border, (p) => !solid[p]);
  for (let p = 0; p < width * height; p++) if (!outside[p]) solid[p] = 1;
  const seeds: number[] = [];
  for (let p = 0; p < Math.min(edge, height) * width; p++)
    if (solid[p]) seeds.push(p);
  const joined = flood(seeds, (p) => solid[p] === 1);
  const kept = withoutStrays(joined, width, height);
  const out = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++)
    if (kept[p]) out[p] = Math.max(alpha[p], 1);
  return out;
}

// Walks from the pixels of `stack` to each neighbour `enter` lets it into; `enter` marks what it has seen.
export function spread(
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

// The first and the last column a mask fills in the rows from `from` up to `to`.
export function columnsOf(
  mask: Uint8Array,
  width: number,
  from: number,
  to: number,
) {
  let left = width;
  let right = -1;
  for (let y = Math.max(0, from); y < to; y++)
    for (let x = 0; x < width; x++)
      if (mask[y * width + x]) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  return { left, right };
}

// A box filter over a mask: a row pass, then a column pass of running sums. `holds` tells from how many
// of a line's `length` pixels about it are in the mask whether a pixel is.
function boxed(
  mask: Uint8Array,
  width: number,
  height: number,
  reach: number,
  holds: (sum: number, length: number) => boolean,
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
        out[at(line, k)] = holds(sums[to] - sums[from], to - from) ? 1 : 0;
      }
    }
    return out;
  };
  const rows = pass(mask, width, height, (y, x) => y * width + x);
  return pass(rows, height, width, (x, y) => y * width + x);
}

type Resized = (
  mask: Uint8Array,
  width: number,
  height: number,
  reach: number,
) => Uint8Array;

// A mask grown by `reach` pixels every way, or shrunk by as many; what lies beyond the picture counts as
// more of the same.
export const grown: Resized = (...args) => boxed(...args, (sum) => sum > 0);
export const shrunk: Resized = (...args) =>
  boxed(...args, (sum, length) => sum === length);

// What of a mask (1 where something is) belongs with the product. Its pieces are what lies within 1.5%
// of the photo of each other (a white product on white is letters and edges, one thing still); the
// product is the piece of the largest box, with what stands on the same ground (another item of a set,
// its bottom in the lowest quarter of the product's height) and what is above it, about its middle and
// no wider (a cap, a dropper). A seller's sticker beside the product's top, a mark the photo already
// carried under it and a ribbon in the air go (photo-background, the sheets of 2026-12-13), and specks
// under 0.02% of the photo; but where three things or more would go beside the product, the photo is
// a composition (an infographic's labels) and stays whole.
export function withoutStrays(mask: Uint8Array, width: number, height: number) {
  const near = grown(
    mask,
    width,
    height,
    Math.max(1, Math.round(Math.min(width, height) * 0.015)),
  );
  const label = new Int32Array(width * height).fill(-1);
  const pieces: {
    area: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
  }[] = [];
  for (let start = 0; start < width * height; start++) {
    if (!near[start] || label[start] >= 0) continue;
    const piece = { area: 0, left: width, right: -1, top: height, bottom: -1 };
    const enter = (p: number) => {
      if (!near[p] || label[p] >= 0) return false;
      label[p] = pieces.length;
      if (mask[p]) {
        const x = p % width;
        const y = (p - x) / width;
        piece.area++;
        piece.left = Math.min(piece.left, x);
        piece.right = Math.max(piece.right, x);
        piece.top = Math.min(piece.top, y);
        piece.bottom = Math.max(piece.bottom, y);
      }
      return true;
    };
    enter(start);
    spread([start], width, height, enter);
    pieces.push(piece);
  }
  const kept = new Uint8Array(width * height);
  if (!pieces.length) return kept;
  const box = (piece: (typeof pieces)[number]) =>
    (piece.right - piece.left + 1) * (piece.bottom - piece.top + 1);
  const main = pieces.reduce((a, b) => (box(b) > box(a) ? b : a));
  const tall = main.bottom - main.top + 1;
  const wide = main.right - main.left + 1;
  const speck = (piece: (typeof pieces)[number]) =>
    piece.area < width * height * 0.0002;
  const keep = pieces.map((piece) => {
    if (piece === main) return true;
    if (speck(piece)) return false;
    const middle = (piece.left + piece.right) / 2;
    const standing =
      piece.bottom >= main.bottom - tall / 4 && piece.top <= main.bottom;
    const above =
      Math.abs(middle - (main.left + main.right) / 2) <= wide / 4 &&
      piece.right - piece.left < wide &&
      piece.bottom <= main.bottom;
    return standing || above;
  });
  const beside = pieces.filter(
    (piece, k) => !keep[k] && !speck(piece) && piece.top <= main.bottom,
  ).length;
  for (let p = 0; p < width * height; p++)
    if (mask[p] && (beside >= 3 ? !speck(pieces[label[p]]) : keep[label[p]]))
      kept[p] = 1;
  return kept;
}

// The colour of a photo's background when it is white already, as the brand sites shoot: 95% of a band
// 2% wide along its edges lighter than 240 in every channel. Its median, channel by channel, or null.
export function paper(rgb: Rgb, width: number, height: number) {
  const band = Math.max(1, Math.round(Math.min(width, height) * 0.02));
  const values: number[][] = [[], [], []];
  let light = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (y >= band && y < height - band && x === band) x = width - band;
      const i = (y * width + x) * 3;
      if (rgb[i] >= 240 && rgb[i + 1] >= 240 && rgb[i + 2] >= 240) light++;
      for (let c = 0; c < 3; c++) values[c].push(rgb[i + c]);
    }
  if (light < values[0].length * 0.95) return null;
  return values.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
}

// A photo already on white needs no model: its paper is brought to pure white, so the crop's edge does
// not show on the frame, and what differs from it by more than 12 is the product, less its strays
// (withoutStrays), which are wiped. Everything else stays as the photo has it, a white part of a white
// product included, which a model loses on white (the sachets of a sheet mask).
export function onWhite(
  rgb: Rgb,
  width: number,
  height: number,
  colour: number[],
) {
  const white = new Uint8Array(rgb.length);
  for (let i = 0; i < rgb.length; i++)
    white[i] = Math.min(255, Math.round((rgb[i] * 255) / colour[i % 3]));
  const mask = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++)
    mask[p] =
      Math.min(white[p * 3], white[p * 3 + 1], white[p * 3 + 2]) < 243 ? 1 : 0;
  const kept = withoutStrays(mask, width, height);
  const alpha = new Uint8Array(width * height).fill(255);
  for (let p = 0; p < width * height; p++) {
    if (!mask[p] || kept[p]) continue;
    const x = p % width;
    const y = (p - x) / width;
    for (let yy = Math.max(0, y - 2); yy <= Math.min(height - 1, y + 2); yy++)
      for (let xx = Math.max(0, x - 2); xx <= Math.min(width - 1, x + 2); xx++)
        alpha[yy * width + xx] = 0;
  }
  return {
    rgb: white,
    alpha,
    box: productBox(
      kept.map((value) => value * 255),
      width,
      height,
    ),
  };
}

export type Box = { left: number; top: number; width: number; height: number };

// The product's box: rows and columns where it has more than a few pixels, so a stray pixel far off
// does not shrink the product in the frame.
export function productBox(alpha: Uint8Array, width: number, height: number) {
  const rows = new Array<number>(height).fill(0);
  const cols = new Array<number>(width).fill(0);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (alpha[y * width + x] > 128) {
        rows[y]++;
        cols[x]++;
      }
  const span = (counts: number[], least: number) => {
    const first = counts.findIndex((count) => count > least);
    let last = counts.length - 1;
    while (last > first && counts[last] <= least) last--;
    return first < 0 ? null : { from: first, to: last };
  };
  const y = span(rows, 3);
  const x = span(cols, 3);
  if (!x || !y) return null;
  return {
    left: x.from,
    top: y.from,
    width: x.to - x.from + 1,
    height: y.to - y.from + 1,
  };
}

// Why a cut-out is not to be trusted, or null: nothing found, nearly the whole photo, or the product
// running into the photo's top or side, where the model took the backdrop or a crop cut the product.
export function doubtful(box: Box | null, width: number, height: number) {
  if (!box || box.width * box.height < width * height * 0.005)
    return 'товару не знайдено';
  if (box.width * box.height > width * height * 0.85)
    return 'товар на весь кадр';
  if (box.top <= 1 || box.left <= 1 || box.left + box.width >= width - 1)
    return 'товар торкається краю';
  return null;
}

export function placement(box: Box) {
  const scale = Math.min(
    (FRAME.width * ZONE.width) / box.width,
    (FRAME.height * ZONE.height) / box.height,
    ZONE.enlarge,
  );
  const width = Math.round(box.width * scale);
  const height = Math.round(box.height * scale);
  return {
    width,
    height,
    left: Math.round((FRAME.width - width) / 2),
    top: Math.round(FRAME.height * ZONE.foot) - height,
  };
}

// The product cut out of the photo and set on white in the frame, as a JPEG.
export async function whitePhoto(
  rgb: Rgb,
  alpha: Uint8Array,
  width: number,
  height: number,
  box: Box,
) {
  const rgba = Buffer.alloc(width * height * 4);
  for (let p = 0; p < width * height; p++) {
    rgba[p * 4] = rgb[p * 3];
    rgba[p * 4 + 1] = rgb[p * 3 + 1];
    rgba[p * 4 + 2] = rgb[p * 3 + 2];
    rgba[p * 4 + 3] = alpha[p];
  }
  const place = placement(box);
  const product = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .extract(box)
    .resize(place.width, place.height)
    .png()
    .toBuffer();
  return sharp({
    create: { ...FRAME, channels: 3, background: '#ffffff' },
  })
    .composite([{ input: product, left: place.left, top: place.top }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

// A Dr.Spiller product brand-site-descriptions left with totispharma's photo alone gets its old
// gallery back but the first photo, which showed what totispharma's does (the product with its box):
// «було 3 — стало 3» (the developer, 2026-12-12).
export function galleryWithSitePhoto<T>(site: T, previous: T[]) {
  return [site, ...previous.slice(1)];
}
