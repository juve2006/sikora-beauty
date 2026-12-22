import Board from './board';
import ProductPack from './product-pack';
import AddToCart from '@/components/shared/product/add-to-cart';
import ProductPrice from '@/components/shared/product/product-price';
import { Link } from '@/i18n/navigation';
import { packWidth } from '@/lib/shelf';
import type { ShelfProduct } from '@/types';

// A white tile's width, where a product has no cut-out.
const TILE = 185;

// A product's place on a board, `height` px of room for its pack over it, and under it the brand, the
// name, the price and the cart's button. Places stand side by side with no gap, so their boards make
// one; where a place's own column is padded, `--start` and `--end` say by how much, for the board to
// reach its edges.
const ProductPlace = ({
  product,
  height,
}: {
  product: ShelfProduct;
  height: number;
}) => {
  const { card, cutout } = product;
  const width = cutout ? packWidth(cutout) * height : TILE;
  return (
    <>
      {/* The ring is inside: a row that scrolls would cut one outside off. */}
      <Link
        href={`/product/${card.slug}`}
        className="group flex flex-col outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <div
          style={{ height }}
          className="flex items-end justify-center px-3.5"
        >
          <div style={{ width }} className="max-w-full">
            <ProductPack product={product} width={width} alt="" />
          </div>
        </div>
        <Board />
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
    </>
  );
};

export default ProductPlace;
