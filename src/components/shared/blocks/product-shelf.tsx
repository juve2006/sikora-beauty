import { cn } from 'cn';
import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';
import AllLink from './all-link';
import ProductPack from './product-pack';
import AddToCart from '@/components/shared/product/add-to-cart';
import ProductPrice from '@/components/shared/product/product-price';
import { Link } from '@/i18n/navigation';
import { packWidth } from '@/lib/shelf';
import type { BlockOf, ShelfProduct } from '@/types';

type Props = {
  title: string;
  href: string;
  label: ReactNode;
  // How many products the linked page lists, not how many stand here.
  count: number;
  tone?: BlockOf<'products'>['tone'];
  products: ShelfProduct[];
};

// Each surface has a text colour of its own (src/lib/palette.ts), and what stands on it reads the
// page's names for one.
const TONES = {
  page: '',
  tint: 'bg-shelf/20 text-foreground [--foreground:var(--shelf-foreground)] [--muted-foreground:var(--shelf-foreground)]',
  highlight:
    'bg-highlight text-foreground [--foreground:var(--highlight-foreground)] [--muted-foreground:var(--highlight-foreground)]',
};

// The packs' room over the board, h-62.5 below, and a white tile's width in it.
const HEIGHT = 250;
const TILE = 185;

// Products standing in a row on a board, a name, a price and the cart's button under each, across the
// column's whole width, past its padding. Below `lg` the row scrolls sideways. From `lg` up to five
// leave room for the heading at their left, and more than eight stand in two rows; fewer than four keep
// a quarter of the row each.
const ProductShelf = ({ title, href, label, count, tone, products }: Props) => {
  const t = useTranslations('Page');
  const side = products.length <= 5;
  const columns =
    products.length <= 8
      ? Math.max(products.length, 4)
      : Math.ceil(products.length / 2);
  return (
    <section
      className={cn(
        '-mx-4 px-4 py-12 sm:-mx-6 sm:px-6 lg:-mx-16 lg:px-16 lg:py-16',
        TONES[tone ?? 'page'],
        side &&
          'lg:grid lg:grid-cols-[minmax(14.5rem,min-content)_minmax(0,1fr)] lg:gap-10',
      )}
    >
      <div
        className={cn(
          'mb-9 flex flex-col items-start gap-2',
          side ? 'lg:mb-0' : 'lg:flex-row lg:items-baseline lg:gap-6',
        )}
      >
        <h2 className="font-heading text-3xl tracking-tight text-balance lg:text-5xl">
          {title}
        </h2>
        <p>{t('productCount', { count })}</p>
        <AllLink
          href={href}
          label={label}
          className={side ? '' : 'lg:ml-auto'}
        />
      </div>
      {/* `relative` keeps the words for a reader inside the row that scrolls: placed by the page, they
          would make the page as wide as the whole row. */}
      <ul
        style={{ '--columns': columns } as CSSProperties}
        className="relative -mx-4 flex snap-x scroll-px-4 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-[repeat(var(--columns),minmax(0,1fr))] lg:gap-y-9 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {products.map((product) => {
          const { card, cutout } = product;
          const width = cutout ? packWidth(cutout) * HEIGHT : TILE;
          return (
            <li
              key={product.id}
              className="flex w-[42%] min-w-40 shrink-0 snap-start flex-col sm:w-1/4 lg:w-auto lg:min-w-0"
            >
              {/* The ring is inside: a row that scrolls would cut one outside off. */}
              <Link
                href={`/product/${card.slug}`}
                className="group flex flex-col outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <div className="flex h-62.5 items-end justify-center px-3.5">
                  <div style={{ width }} className="max-w-full">
                    <ProductPack product={product} width={width} alt="" />
                  </div>
                </div>
                <div className="h-2.5 bg-primary" />
                <span className="mt-3.5 pr-3.5 text-sm">{card.brand}</span>
                <span className="mt-0.5 mr-3.5 line-clamp-3 leading-snug font-medium wrap-break-word group-hover:underline">
                  {card.name}
                </span>
              </Link>
              {/* In a column too narrow for both, the button goes under the price. */}
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 pr-2 lg:pr-3.5">
                <ProductPrice
                  price={card.price}
                  regularPrice={card.regularPrice}
                  stacked
                  className="leading-tight font-semibold xl:text-lg"
                />
                <AddToCart
                  id={product.id}
                  availability={card.availability}
                  name={card.name}
                  round
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default ProductShelf;
