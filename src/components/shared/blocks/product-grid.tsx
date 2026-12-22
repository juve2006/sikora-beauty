import type { ReactNode } from 'react';
import type { CardProduct } from '@/types';
import BlockHeading from './block-heading';
import ProductCard from '@/components/shared/product/product-card';

type Props = {
  title: string;
  href: string;
  label: ReactNode;
  products: { id: number; card: CardProduct }[];
};

// A products block as cards: its title, a link to all of its products and the cards.
const ProductGrid = ({ title, href, label, products }: Props) => (
  <section className="pt-8 pb-6">
    <BlockHeading title={title} href={href} label={label} />
    <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard product={product.card} />
        </li>
      ))}
    </ul>
  </section>
);

export default ProductGrid;
