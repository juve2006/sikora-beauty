import 'server-only';

import config from '@payload-config';
import { getPayload, type Where } from 'payload';
import { cache } from 'react';

import { getCatalogTerm } from '@/lib/actions/category.actions';
import { getCutouts, getListingProducts } from '@/lib/actions/product.actions';
import { COLLECTIONS } from '@/lib/constants';
import { brandsInTurn } from '@/lib/shelf';
import type { Config } from '@/payload-types';
import type { BlockOf } from '@/types';

type ProductsBlock = BlockOf<'products'>;

// A storefront page by its address, in the page's language; `home` is the home page. Cached per
// request: the page and its metadata read the same one.
export const getPage = cache(async (slug: string, locale: Config['locale']) => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'pages',
    where: { slug: { equals: slug } },
    locale,
    depth: 1,
    limit: 1,
    overrideAccess: false,
  });
  return docs[0] ?? null;
});

// Which products a block takes, and the page that lists them all. None once its category or brand is
// deleted or has no address.
async function productsSource(
  { collection, category, brand }: ProductsBlock,
  locale: Config['locale'],
): Promise<{ href: string; where: Where } | null> {
  if (collection === 'brand') {
    if (!brand || typeof brand !== 'object' || !brand.slug) return null;
    return {
      href: `/brand/${brand.slug}`,
      where: { brand: { equals: brand.id } },
    };
  }
  if (collection === 'category') {
    if (!category || typeof category !== 'object' || !category.slug)
      return null;
    const found = await getCatalogTerm(category.slug, locale);
    if (!found) return null;
    // A zone's products are its categories'.
    const { term, zone, categories } = found;
    const terms = term.id === zone.id ? categories : [term];
    return {
      href: `/catalog/${category.slug}`,
      where: { categories: { in: terms.map(({ id }) => id) } },
    };
  }
  return {
    href: `/collection/${collection}`,
    where: { [COLLECTIONS[collection]]: { equals: true } },
  };
}

// What a products block shows, the newest first, or nothing, which hides it. A shelf and a showcase
// take only what is in stock, a category's brands in turn: its newest are often one brand's. `count`
// is how many products the linked page lists.
export async function getBlockProducts(
  block: ProductsBlock,
  locale: Config['locale'],
) {
  const source = await productsSource(block, locale);
  if (!source) return null;
  const all = await getListingProducts(source.where, locale);
  const cards = block.look === 'cards';
  const newest = all
    .filter(({ availability }) => cards || availability === 'in_stock')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const inTurn = !cards && block.collection === 'category';
  const shown = (inTurn ? brandsInTurn(newest) : newest).slice(0, block.limit);
  if (shown.length === 0) return null;
  const cutouts = await getCutouts(
    cards ? [] : shown.flatMap(({ cutout }) => cutout ?? []),
  );
  return {
    href: source.href,
    count: all.length,
    products: shown.map(({ id, card, cutout }) => ({
      id,
      card,
      cutout: cutout == null ? undefined : cutouts.get(cutout),
    })),
  };
}
