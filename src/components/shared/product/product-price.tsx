import { cn } from 'cn';
import { useTranslations } from 'next-intl';
import { formatHryvnias } from '@/lib/utils';

// The price is integer kopiyky (RULES.md); it is formatted, never divided into a float. While a
// discount runs, the regular price stands crossed out beside the one paid, as the client's reference
// has it, or under it where `stacked`, and a screen reader hears what it is: <s> itself is not
// announced.
const ProductPrice = ({
  price,
  regularPrice,
  stacked = false,
  className,
}: {
  price: number;
  regularPrice?: number;
  stacked?: boolean;
  className?: string;
}) => {
  const t = useTranslations('Product');
  const amount = (value: number) =>
    t('price', { amount: formatHryvnias(value) });
  return (
    <p className={className}>
      {amount(price)}
      {regularPrice != null && (
        <s
          className={cn(
            'text-[0.75em] font-normal whitespace-nowrap text-muted-foreground',
            stacked ? 'block' : 'ml-2',
          )}
        >
          <span className="sr-only">{t('regularPrice')} </span>
          {amount(regularPrice)}
        </s>
      )}
    </p>
  );
};

export default ProductPrice;
