import type { Cutout } from '@/types';

// How products stand on a shelf (GLOSSARY: Shelf, Showcase). Pure.

// A pack's width, as a share of its shelf's height, from the shape of its cut-out: a jar and a bottle
// take about the same area, so neither looks huge beside the other, and none is taller than the shelf.
// Nobody measured the real packs, so their sizes to one another are not kept.
export function packWidth({ width, height }: Pick<Cutout, 'width' | 'height'>) {
  const tall = Math.min(1, 0.55 * Math.sqrt(height / width));
  return (tall * width) / height;
}

// The first of each brand, then the second of each, and so on; within a brand the order stays.
export function brandsInTurn<T extends { terms: { brand: string[] } }>(
  products: T[],
) {
  const seen = new Map<string, number>();
  return products
    .map((product) => {
      const brand = product.terms.brand[0] ?? '';
      const turn = seen.get(brand) ?? 0;
      seen.set(brand, turn + 1);
      return { product, turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ product }) => product);
}
