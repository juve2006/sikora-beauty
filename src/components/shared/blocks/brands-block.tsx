import BrandNames from './brand-names';
import { getBrands } from '@/lib/actions/category.actions';
import type { Config } from '@/payload-types';
import type { BlockOf } from '@/types';

// The brands a shopper can buy, by their names; with none the block is not shown.
const BrandsBlock = async ({
  block,
  locale,
}: {
  block: BlockOf<'brands'>;
  locale: Config['locale'];
}) => {
  const brands = await getBrands(locale);
  if (brands.length === 0) return null;
  return <BrandNames title={block.title} brands={brands} />;
};

export default BrandsBlock;
