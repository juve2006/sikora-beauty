import { cn } from 'cn';
import type { CSSProperties, ReactNode } from 'react';
import Paragraphs from './paragraphs';
import ProductPack from './product-pack';
import ProductPrice from '@/components/shared/product/product-price';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { packWidth } from '@/lib/shelf';
import type { ShelfProduct } from '@/types';

type Props = {
  title: string;
  text?: string | null;
  href: string;
  label: ReactNode;
  products: ShelfProduct[];
};

// The tallest pack, and a white tile's width; below `lg` both are 0.72 of it.
const HEIGHT = 370;
const TILE = 200;

// The store's large shelf: big words, a few more beside them with the way to all of its products, and
// the packs on a dark strip that holds a brand and a price under each. It takes the column's whole
// width, past its padding. From `lg` a row too long gives up the same share of every pack, down to 0.6
// or to its brand's name; past that, and always below `lg`, it scrolls sideways.
const ProductShowcase = ({ title, text, href, label, products }: Props) => (
  <section className="-mx-4 bg-shelf/45 pt-12 text-foreground [--foreground:var(--shelf-foreground)] [--muted-foreground:var(--shelf-foreground)] sm:-mx-6 lg:-mx-16 lg:pt-16">
    <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 px-4 pb-11 sm:px-6 lg:flex-nowrap lg:px-16">
      <h2 className="max-w-full font-heading text-[clamp(2.625rem,6.2vw,5.5rem)] leading-none font-medium tracking-tighter text-balance wrap-break-word">
        {title}
      </h2>
      <div className="flex max-w-sm flex-col items-start gap-5 lg:shrink-0">
        {text && <Paragraphs text={text} className="text-lg" />}
        <Button asChild size="lg" className="rounded-full">
          <Link href={href}>{label}</Link>
        </Button>
      </div>
    </div>
    {/* The strip is the row's own ground, inside what scrolls: a scrollbar that takes room lies below
        it, not between it and the packs. */}
    <div className="relative snap-x scroll-px-4 overflow-x-auto sm:scroll-px-6 lg:scroll-px-16">
      <ul
        className={cn(
          'flex w-max min-w-full items-end gap-4 bg-linear-to-t from-primary to-primary bg-size-[100%_5rem] bg-bottom bg-no-repeat px-4 sm:px-6 lg:w-full lg:min-w-min lg:px-16',
          products.length < 7 ? 'lg:justify-around' : 'lg:justify-between',
        )}
      >
        {products.map((product) => {
          const { card, cutout } = product;
          const width = cutout ? packWidth(cutout) * HEIGHT : TILE;
          return (
            <li
              key={product.id}
              style={{ '--pack': `${width}px` } as CSSProperties}
              className="min-w-24 shrink-0 snap-start lg:min-w-auto lg:shrink lg:basis-(--pack)"
            >
              <Link
                href={`/product/${card.slug}`}
                className="flex flex-col items-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
              >
                <div className="w-[calc(var(--pack)*0.72)] lg:w-full lg:max-w-(--pack) lg:min-w-[calc(var(--pack)*0.6)]">
                  <ProductPack
                    product={product}
                    width={width}
                    alt={card.name}
                  />
                </div>
                <div className="flex h-20 w-full flex-col items-center justify-center text-center text-sm text-primary-foreground [--muted-foreground:var(--primary-foreground)]">
                  <span className="whitespace-nowrap">{card.brand}</span>
                  <ProductPrice
                    price={card.price}
                    regularPrice={card.regularPrice}
                    stacked
                    className="leading-tight font-semibold"
                  />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  </section>
);

export default ProductShowcase;
