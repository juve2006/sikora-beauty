import type { Media, Product } from '@/payload-types';
import { MARKED_PHOTOS } from '@/lib/constants';
import { offerPrice } from '@/lib/utils';

// What the product page derives from a product it read.

// A relationship read at depth 1: what the reader may see arrives as a document, the rest as an id.
export function populated<T extends object>(
  values: (number | T)[] | null | undefined,
): T[] {
  return (values ?? []).filter(
    (value): value is T => typeof value === 'object',
  );
}

// The product's photos in the admin's order; the first is the main one.
export function photos(
  images: Product['images'],
): { url: string; alt: string }[] {
  return populated<Media>(images).flatMap((image) =>
    image.url ? [{ url: image.url, alt: image.alt }] : [],
  );
}

// A product's photos as the storefront shows them: with the store's mark, by the endpoint in
// src/lib/watermark.ts, which answers only a photo's current file name. A text block's photo takes
// `photos` and no mark; a banner's reads its upload whole (hero.tsx); a shelf shows a product's cut-out,
// with no mark, when it has one (`getShelfProducts`, product.actions.ts).
export function productPhotos(
  images: Product['images'],
): { url: string; alt: string }[] {
  return populated<Media>(images).flatMap(({ id, filename, url, alt }) =>
    url && filename
      ? [
          {
            url: `/api${MARKED_PHOTOS}/${id}/${encodeURIComponent(filename)}`,
            alt,
          },
        ]
      : [],
  );
}

// Deleting a brand leaves its products with none: the database sets the reference to null, which
// the generated type does not admit.
export function brandName(brand: Product['brand'] | null): string | null {
  return brand && typeof brand === 'object' ? brand.name : null;
}

const availability = {
  in_stock: 'InStock',
  made_to_order: 'MadeToOrder',
  out_of_stock: 'OutOfStock',
} as const;

type Sale = Pick<Product, 'price' | 'salePrice'>;

// What a shopper pays for one: the owner's discounted price while it is set, above 0 and below the
// price, else the price. Every place that shows, sorts or charges a price takes it from here
// (adr-20261217-a-discount-is-a-second-price).
export const paidPrice = ({ price, salePrice }: Sale) =>
  salePrice != null && salePrice > 0 && salePrice < price ? salePrice : price;

// A card's prices: the one paid, and while a discount runs the price crossed out beside it.
export const cardPrices = (product: Sale) => {
  const price = paidPrice(product);
  return price < product.price
    ? { price, regularPrice: product.price }
    : { price };
};

// schema.org Product for search results: the price a shopper sees and whether they can get it.
// `url` is the page's absolute address; a photo's is a path, resolved against it.
export function productJsonLd(product: Product, url: URL) {
  const brand = brandName(product.brand);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.shortDescription ?? undefined,
    url: url.href,
    image: productPhotos(product.images).map(
      (photo) => new URL(photo.url, url).href,
    ),
    brand: brand ? { '@type': 'Brand', name: brand } : undefined,
    offers: {
      '@type': 'Offer',
      price: offerPrice(paidPrice(product)),
      priceCurrency: 'UAH',
      availability: `https://schema.org/${availability[product.availability]}`,
    },
  };
}

// A product text holding "</script>" would end the tag early: `<` is escaped.
export function jsonLdScript(data: object): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
