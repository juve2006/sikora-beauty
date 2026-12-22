import { cn } from 'cn';
import BrandsBlock from './brands-block';
import ConsultationBlock from './consultation-block';
import Hero from './hero';
import type { ReactNode } from 'react';
import HeroSlider from './hero-slider';
import PostsBlock from './posts-block';
import ProductsBlock from './products-block';
import SkinTypeRoutine from './skin-type-routine';
import TextBlock from './text-block';
import Tiles from './tiles';
import { getSkinTypeRoutines } from '@/lib/actions/finder.actions';
import { groupBanners, shownBlocks } from '@/lib/blocks';
import type { Config } from '@/payload-types';
import type { PageBlock } from '@/types';

type Props = {
  title: string;
  description?: string;
  blocks: PageBlock[];
  locale: Config['locale'];
  // Under the heading, with it: a post's day and cover. A post keeps its heading over any block.
  children?: ReactNode;
};

// A page's blocks in the admin's order, under the page's own heading unless a banner or the skin type
// block opens it and is the page's h1; the page's banners are one slider, at the first one's place. The
// skin types' routines are read here, before the heading: with nothing to show the block is not there,
// and the next one opens the page.
const PageBlocks = async ({
  title,
  description,
  blocks: saved,
  locale,
  children,
}: Props) => {
  const routines = saved.some(({ blockType }) => blockType === 'skinType')
    ? await getSkinTypeRoutines(locale)
    : null;
  const blocks = shownBlocks(saved, routines !== null);
  const opening = blocks[0]?.blockType;
  const heading =
    children !== undefined || (opening !== 'hero' && opening !== 'skinType');
  return (
    // The invitation at a page's foot stands on the footer: asked of what is shown, as a banner after it
    // is a slide of the slider above, and a block with nothing to show is not there.
    <main className="mx-auto w-full max-w-page flex-1 px-4 pb-16 has-[>[data-slot=consultation]:last-child]:pb-0 sm:px-6 lg:px-16">
      {heading && (
        <div
          className={cn(
            'pt-10 sm:pt-16',
            // The one block whose ground starts at once.
            opening === 'consultation' && 'pb-8',
          )}
        >
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
              {description}
            </p>
          )}
          {children}
        </div>
      )}
      {groupBanners(blocks).map((block, index) => {
        if (Array.isArray(block)) {
          // Banners take the column's whole width, past its padding.
          const slides = block.map((banner, slide) => (
            <Hero
              key={banner.id ?? slide}
              block={banner}
              first={!heading && index === 0 && slide === 0}
            />
          ));
          return (
            <div
              key={block[0].id ?? index}
              className="-mx-4 sm:-mx-6 lg:-mx-16"
            >
              {slides.length > 1 ? <HeroSlider slides={slides} /> : slides}
            </div>
          );
        }
        const key = block.id ?? index;
        switch (block.blockType) {
          case 'products':
            return <ProductsBlock key={key} block={block} locale={locale} />;
          case 'skinType':
            return (
              routines && (
                <SkinTypeRoutine
                  key={key}
                  title={block.title}
                  text={block.text}
                  first={!heading && index === 0}
                  {...routines}
                />
              )
            );
          case 'tiles':
            return <Tiles key={key} block={block} locale={locale} />;
          case 'brands':
            return <BrandsBlock key={key} block={block} locale={locale} />;
          case 'posts':
            return <PostsBlock key={key} block={block} locale={locale} />;
          case 'consultation':
            return <ConsultationBlock key={key} block={block} />;
          case 'text':
            return <TextBlock key={key} block={block} />;
        }
      })}
    </main>
  );
};

export default PageBlocks;
