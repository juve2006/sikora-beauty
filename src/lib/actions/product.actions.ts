import 'server-only';

import config from '@payload-config';
import { getPayload, type Where } from 'payload';
import { cache } from 'react';

import type { Config, Media, Product } from '@/payload-types';

import type { Cutout, ListingProduct, ShelfProduct } from '@/types';
import {
  brandName,
  cardPrices,
  paidPrice,
  populated,
  productPhotos,
} from '@/lib/product-page';

// The storefront's reads of the catalog: published products only — the Local API skips access
// control unless told not to (RULES.md) — in the page's language, with the Ukrainian fallback.

type Locale = Config['locale'];

// Cached per request: the page and its metadata read the same product.
export const getProduct = cache(async (slug: string, locale: Locale) => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug } },
    locale,
    depth: 1,
    limit: 1,
    overrideAccess: false,
    // Related products are read by getRelated, with what a card shows.
    populate: { products: { slug: true } },
  });
  return docs[0] ?? null;
});

// A related product still in draft is left out; the rest keep the cosmetologist's order.
export async function getRelated(product: Product, locale: Locale) {
  const ids = (product.related ?? []).map((related) =>
    typeof related === 'object' ? related.id : related,
  );
  if (ids.length === 0) return [];
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'products',
    where: { id: { in: ids } },
    locale,
    depth: 1,
    limit: ids.length,
    overrideAccess: false,
    select: {
      name: true,
      slug: true,
      brand: true,
      price: true,
      salePrice: true,
      volume: true,
      volumeUnit: true,
      availability: true,
      madeToOrderDays: true,
      shortDescription: true,
      images: true,
    },
  });
  return docs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

const termSlugs = (
  terms: (number | { slug?: string | null } | null)[] | null | undefined,
) =>
  (terms ?? []).flatMap((term) =>
    term && typeof term === 'object' && term.slug ? [term.slug] : [],
  );

// The first photo's cut-out, by its id: the depth of these reads ends at the photo.
const cutoutId = (images: Product['images']) => {
  const cutout = populated<Media>(images)[0]?.cutout;
  return typeof cutout === 'object' ? cutout?.id : cutout;
};

// A list's products as they stand on a shelf, each with its cut-out. One whose size is not known is left
// out: a pack is as wide as its proportions say (src/lib/shelf.ts).
export async function getShelfProducts(
  products: (Omit<ShelfProduct, 'cutout'> & { cutout?: number | null })[],
): Promise<ShelfProduct[]> {
  const ids = products.flatMap(({ cutout }) => cutout ?? []);
  const cutouts = new Map<number, Cutout>();
  if (ids.length > 0) {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({
      collection: 'media',
      where: { id: { in: ids } },
      depth: 0,
      pagination: false,
      overrideAccess: false,
    });
    for (const { id, url, width, height } of docs)
      if (url && width && height) cutouts.set(id, { url, width, height });
  }
  return products.map(({ id, card, cutout }) => ({
    id,
    card,
    cutout: cutout == null ? undefined : cutouts.get(cutout),
  }));
}

// Every published product a list may show, with what its card shows and its terms' slugs.
// ponytail: the whole zone in memory for listing.ts; a query per facet when a zone holds thousands.
export async function getListingProducts(where: Where, locale: Locale) {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'products',
    where,
    locale,
    depth: 1,
    pagination: false,
    overrideAccess: false,
    select: {
      name: true,
      slug: true,
      brand: true,
      price: true,
      salePrice: true,
      volume: true,
      volumeUnit: true,
      availability: true,
      madeToOrderDays: true,
      shortDescription: true,
      images: true,
      createdAt: true,
      categories: true,
      skinTypes: true,
      skinConditions: true,
      skinConcerns: true,
    },
    populate: {
      brands: { name: true, slug: true },
      categories: { slug: true },
      'skin-types': { slug: true },
      'skin-conditions': { slug: true },
      'skin-concerns': { slug: true },
    },
  });
  return docs.map((product) => ({
    id: product.id,
    price: paidPrice(product),
    availability: product.availability,
    createdAt: product.createdAt,
    categories: (product.categories ?? []).map((category) =>
      typeof category === 'object' ? category.id : category,
    ),
    terms: {
      type: termSlugs(product.skinTypes),
      condition: termSlugs(product.skinConditions),
      concern: termSlugs(product.skinConcerns),
      brand: termSlugs([product.brand]),
    },
    cutout: cutoutId(product.images),
    card: {
      id: product.id,
      name: product.name,
      slug: product.slug ?? String(product.id),
      brand: brandName(product.brand) ?? '',
      ...cardPrices(product),
      volume: product.volume,
      volumeUnit: product.volumeUnit,
      availability: product.availability,
      madeToOrderDays: product.madeToOrderDays,
      shortDescription: product.shortDescription,
      photo: productPhotos(product.images)[0],
    },
  })) satisfies ListingProduct[];
}
