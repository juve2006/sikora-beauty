'use client';

import { cn } from 'cn';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import Board from './board';
import Paragraphs from './paragraphs';
import ProductPlace from './product-place';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { TypeRoutine } from '@/types';

type Props = {
  title: string;
  text?: string | null;
  // Never empty.
  types: TypeRoutine[];
  // Whether the care finder is there to go to.
  finder: boolean;
  // The page's first block: its title is the page's h1.
  first?: boolean;
};

// The packs' room over the board.
const HEIGHT = 290;
// The steps' grounds, each lighter than the one before; from the fifth on the last. All of them are in
// SHADES (src/lib/palette.ts).
const GROUNDS = [
  'bg-shelf',
  'bg-shelf/80',
  'bg-shelf/60',
  'bg-shelf/40',
  'bg-shelf/20',
];

// The block «Тип шкіри»: a button for each skin type, «Суха» pressed at first or the first there is,
// and the pressed one's routine, a product a step on one board across the column's whole width, past its
// padding. Below `lg`, and where the steps are too many for it, the row scrolls sideways. The first
// step's words stand on the column's own edge.
const SkinTypeRoutine = ({
  title,
  text,
  types,
  finder,
  first = false,
}: Props) => {
  const t = useTranslations('Page.skinType');
  const finderText = useTranslations('Finder');
  const row = useId();
  const [picked, setPicked] = useState('dry');
  const shown = types.find(({ slug }) => slug === picked) ?? types[0];
  const Title = first ? 'h1' : 'h2';
  const Step = first ? 'h2' : 'h3';
  return (
    <section className="-mx-4 sm:-mx-6 lg:-mx-16">
      <div
        className={cn(
          'main-ground bg-background px-4 py-12 text-foreground sm:px-6 lg:px-16',
          // Under the header it runs into it, from edge to edge of the window.
          first && 'bleed-background',
        )}
      >
        <Title className="font-heading font-medium text-[clamp(2.625rem,6.2vw,5.5rem)] leading-none tracking-tighter text-balance wrap-break-word">
          {title}
        </Title>
        {text && <Paragraphs text={text} className="mt-4.5 text-lg" />}
        <div
          role="group"
          aria-label={t('label')}
          className="mt-6.5 flex flex-wrap gap-2.5"
        >
          {types.map(({ slug, title }) => (
            <Button
              key={slug}
              size="lg"
              aria-pressed={slug === shown.slug}
              aria-controls={row}
              onClick={() => setPicked(slug)}
              className="h-auto min-h-12 max-w-full rounded-full border-highlight bg-transparent py-2 whitespace-normal text-foreground ring-offset-2 ring-offset-background hover:bg-transparent hover:underline focus-visible:border-highlight focus-visible:ring-foreground aria-pressed:bg-highlight aria-pressed:text-highlight-foreground"
            >
              {title}
            </Button>
          ))}
        </div>
      </div>
      {/* A new row for each type, so it starts at its first step. `relative` keeps the words for a
          reader inside it, as on a shelf. The steps' names share a grid row, so one on two lines moves
          every board with its own. From `lg` a step takes no width from its words (contain), and the
          room left is shared out evenly over the paddings. `--end` is the page's padding less the
          0.875rem a product's place keeps on its right (ProductPlace). */}
      <ol
        key={shown.slug}
        id={row}
        aria-label={shown.title}
        className="relative grid snap-x auto-cols-[minmax(76%,1fr)] grid-flow-col grid-rows-[auto_1fr] overflow-x-auto sm:auto-cols-[minmax(18rem,1fr)] lg:auto-cols-auto"
      >
        {shown.steps.map(({ id, title, product }, index) => (
          <li
            key={id}
            className={cn(
              'row-span-2 grid snap-start grid-cols-1 grid-rows-subgrid py-6.5 pr-(--end) pl-(--start) text-foreground [--end:0.125rem] [--foreground:var(--shelf-foreground)] [--muted-foreground:var(--shelf-foreground)] [--start:1rem] sm:[--start:1.5rem] lg:min-w-[calc(9.5rem+var(--start)+var(--end))] lg:[contain:inline-size] lg:first:[--start:4rem] lg:last:[--end:3.125rem] xl:min-w-[calc(10.5rem+var(--start)+var(--end))]',
              GROUNDS[Math.min(index, GROUNDS.length - 1)],
            )}
          >
            <Step className="mb-5 flex items-baseline gap-2.5 font-heading text-2xl font-medium tracking-tight wrap-anywhere xl:text-3xl">
              <span className="font-sans text-base font-normal tracking-normal">
                {index + 1}
              </span>
              {title}
            </Step>
            <div className="flex flex-col">
              {product ? (
                <ProductPlace product={product} height={HEIGHT} />
              ) : (
                <>
                  <p
                    style={{ height: HEIGHT }}
                    className="flex items-end pr-3.5 pb-4"
                  >
                    {finderText('emptyStep')}
                  </p>
                  <Board />
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 px-4 py-7.5 sm:px-6 lg:px-16">
        <p>
          {finder && (
            <strong className="block text-xl font-medium">{t('unsure')}</strong>
          )}
          {t('disclaimer')}
        </p>
        {finder && (
          <Button
            asChild
            size="lg"
            className="rounded-full bg-highlight text-highlight-foreground hover:bg-highlight hover:underline"
          >
            <Link href="/care-finder">{finderText('start')}</Link>
          </Button>
        )}
      </div>
    </section>
  );
};

export default SkinTypeRoutine;
