'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import BlockHeading from './block-heading';
import BrandTile from '@/components/shared/brand/brand-tile';
import { Button } from '@/components/ui/button';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel';
import { cn } from '@/lib/utils';
import type { BrandList } from '@/types';

// A brands block as it shows: its title, a link to every brand and one row of tiles. Once they outgrow
// the column, arrows on its edges move the row a screenful at a time, round in a loop, where a
// scrollbar used to (the client's wish, 2026-12); a swipe and the keyboard's arrows do too. While the
// tiles fit, there is nothing to move and no arrow.
const BrandStrip = ({
  title,
  brands,
}: {
  title: string;
  brands: BrandList;
}) => {
  const t = useTranslations('Page');
  const [api, setApi] = useState<CarouselApi>();
  const [moves, setMoves] = useState(false);
  // Embla turns its loop off, and can scroll nowhere, while every tile fits.
  const watch = useCallback((carousel: CarouselApi) => {
    if (!carousel) return;
    setApi(carousel);
    const update = () => setMoves(carousel.canScrollNext());
    update();
    carousel.on('reInit', update);
  }, []);
  // Opaque in both themes: the outline button's dark fill is see-through, and a logo would show in it.
  const arrow =
    'absolute top-1/2 -translate-y-1/2 rounded-full shadow-sm dark:bg-background dark:hover:bg-muted';

  return (
    <section className="pt-8 pb-6">
      <BlockHeading title={title} href="/brands" label={t('allBrands')} />
      <Carousel
        setApi={watch}
        opts={{ align: 'start', loop: true, slidesToScroll: 'auto' }}
        aria-label={title}
        className="mt-6"
      >
        <CarouselContent className="-ml-3">
          {brands.map((brand) => (
            <CarouselItem
              key={brand.slug}
              className="basis-43 pl-3 sm:basis-51"
            >
              <BrandTile
                title={brand.title}
                logo={brand.logo}
                href={`/brand/${brand.slug}`}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
        {moves && (
          <>
            <Button
              variant="outline"
              size="icon"
              className={cn(arrow, 'left-2')}
              onClick={() => api?.scrollPrev()}
              aria-label={t('previousBrands')}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className={cn(arrow, 'right-2')}
              onClick={() => api?.scrollNext()}
              aria-label={t('nextBrands')}
            >
              <ArrowRight aria-hidden />
            </Button>
          </>
        )}
      </Carousel>
    </section>
  );
};

export default BrandStrip;
