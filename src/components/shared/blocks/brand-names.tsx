import { useTranslations } from 'next-intl';
import BlockHeading from './block-heading';
import { Link } from '@/i18n/navigation';
import type { BrandList } from '@/types';

// A brands block as it shows: every brand's name in big words with how many products it has, the
// largest first, each leading to its page. The logos are on `/brands` and on a brand's own page.
const BrandNames = ({
  title,
  brands,
}: {
  title: string;
  brands: BrandList;
}) => {
  const t = useTranslations('Page');
  return (
    <section className="py-12 lg:py-16">
      <BlockHeading title={title} />
      <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1 sm:gap-x-10 lg:gap-x-13">
        {[...brands]
          .sort((a, b) => b.count - a.count)
          .map(({ slug, title, count }) => (
            <li key={slug} className="max-w-full">
              <Link
                href={`/brand/${slug}`}
                className="inline-block max-w-full rounded-sm py-1 font-heading text-[clamp(2.125rem,3.5vw,3.375rem)] leading-tight font-medium tracking-tighter wrap-break-word outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {title}
                <span
                  aria-hidden
                  className="ml-2 inline-block font-sans text-base font-normal tracking-normal"
                >
                  {count}
                </span>
                <span className="sr-only">
                  {` ${t('productCount', { count })}`}
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
};

export default BrandNames;
