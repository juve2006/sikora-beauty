import { useTranslations } from 'next-intl';
import { formatHryvnias } from '@/lib/utils';

// The price is integer kopiyky (RULES.md); it is formatted, never divided into a float. While a
// discount runs, the regular price stands crossed out beside the one paid, as the client's reference
// has it, and a screen reader hears what it is: <s> itself is not announced.
const ProductPrice = ({
  price,
  regularPrice,
  className,
}: {
  price: number;
  regularPrice?: number;
  className?: string;
}) => {
  const t = useTranslations('Product');
  const amount = (value: number) =>
    t('price', { amount: formatHryvnias(value) });
  return (
    <p className={className}>
      {amount(price)}
      {regularPrice != null && (
        <s className="ml-2 text-[0.75em] font-normal whitespace-nowrap text-muted-foreground">
          <span className="sr-only">{t('regularPrice')} </span>
          {amount(regularPrice)}
        </s>
      )}
    </p>
  );
};

export default ProductPrice;
