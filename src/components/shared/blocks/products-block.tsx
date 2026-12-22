import { getTranslations } from 'next-intl/server';
import ProductGrid from './product-grid';
import ProductShelf from './product-shelf';
import ProductShowcase from './product-showcase';
import { getBlockProducts } from '@/lib/actions/page.actions';
import type { Config } from '@/payload-types';
import type { BlockOf } from '@/types';

// A products block in the look its owner picked, with a link to the page of all its products. With
// nothing to show it is hidden.
const ProductsBlock = async ({
  block,
  locale,
}: {
  block: BlockOf<'products'>;
  locale: Config['locale'];
}) => {
  const shown = await getBlockProducts(block, locale);
  if (!shown) return null;
  const { count, href, products } = shown;
  const { collection, title } = block;
  const t = await getTranslations('Page');
  // A collection's link names it; a category's and a brand's is the same words on every shelf, so a
  // reader hears which one.
  const label =
    collection === 'category' || collection === 'brand' ? (
      <span>
        {t('seeAll')}
        <span className="sr-only">: {title}</span>
      </span>
    ) : (
      t(`allOf.${collection}`)
    );
  const props = { title, href, label, products };
  switch (block.look) {
    case 'shelf':
      return <ProductShelf {...props} count={count} tone={block.tone} />;
    case 'showcase':
      return <ProductShowcase {...props} text={block.text} />;
    case 'cards':
      return <ProductGrid {...props} />;
  }
};

export default ProductsBlock;
