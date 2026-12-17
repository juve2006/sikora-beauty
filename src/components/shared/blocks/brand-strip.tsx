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
import type { BrandList } from '@/types';

// A brands block as it shows: its title, a link to every brand and one row of tiles that fills the
// column exactly — two on a phone, three from sm, four from lg — so no tile is cut at the edge. Once
// the brands outgrow the row, arrows in the heading row, clear of the logos, move it a screenful at a
// time, and an arrow that can move nothing is disabled; no loop, since a few brands past the row
// would loop by a tile or not at all (the client's wish for arrows, 2026-12). A swipe and the
// keyboard's arrows move it too; while the tiles fit, there is no arrow.
const BrandStrip = ({
  title,
  brands,
}: {
  title: string;
  brands: BrandList;
}) => {
  const t = useTranslations('Page');
  const [api, setApi] = useState<CarouselApi>();
  const [can, setCan] = useState({ prev: false, next: false });
  const watch = useCallback((carousel: CarouselApi) => {
    if (!carousel) return;
    setApi(carousel);
    const update = () =>
      setCan({
        prev: carousel.canScrollPrev(),
        next: carousel.canScrollNext(),
      });
    update();
    carousel.on('select', update).on('reInit', update);
  }, []);
  const moves = can.prev || can.next;

  return (
    <section className="pt-8 pb-6">
      <BlockHeading title={title} href="/brands" label={t('allBrands')}>
        {moves && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              disabled={!can.prev}
              onClick={() => api?.scrollPrev()}
              aria-label={t('previousBrands')}
            >
              <ArrowLeft aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="rounded-full"
              disabled={!can.next}
              onClick={() => api?.scrollNext()}
              aria-label={t('nextBrands')}
            >
              <ArrowRight aria-hidden />
            </Button>
          </div>
        )}
      </BlockHeading>
      <Carousel
        setApi={watch}
        opts={{ align: 'start', slidesToScroll: 'auto' }}
        aria-label={title}
        className="mt-6"
      >
        <CarouselContent className="-ml-3">
          {brands.map((brand) => (
            <CarouselItem
              key={brand.slug}
              className="basis-1/2 pl-3 sm:basis-1/3 lg:basis-1/4"
            >
              <BrandTile
                title={brand.title}
                logo={brand.logo}
                href={`/brand/${brand.slug}`}
              />
            </CarouselItem>
          ))}
        </CarouselContent>
      </Carousel>
    </section>
  );
};

export default BrandStrip;
