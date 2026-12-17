import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Paragraphs from './paragraphs';
import TrustBadges from './trust-badges';
import { photos } from '@/lib/product-page';
import { internalPath } from '@/lib/validators';
import type { BlockOf } from '@/types';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

// A page's opening, as the client's mockup has it: from lg the photo across the column behind the
// text, which stands on its left over a fade of the page's colour, so any photo keeps it legible in
// both themes; on a phone or a tablet the photo whole across the screen above the text, which would
// cover the photo's middle, its subject (the client's ask, 2026-12). The page's h1 when it comes
// first, a subtitle, a text, a button to a page of this store and the store's three promises.
// Without a photo it stands on the muted surface; in a slider it fills the tallest slide's height.
const Hero = ({ block, first }: { block: BlockOf<'hero'>; first: boolean }) => {
  const Heading = first ? 'h1' : 'h2';
  const [photo] = photos(block.image ? [block.image] : []);
  // Checked on save; checked again, as an href.
  const link = internalPath.safeParse(block.buttonLink).data;
  return (
    <section className="relative isolate flex h-full min-h-104 flex-col justify-center overflow-hidden bg-muted lg:flex-row lg:items-center">
      {photo && (
        <>
          <div className="relative aspect-4/3 w-full sm:aspect-video lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto">
            <Image
              src={photo.url}
              alt={photo.alt}
              fill
              priority={first}
              sizes="(min-width: 1440px) 1440px, 100vw"
              className="object-cover"
            />
          </div>
          <div
            aria-hidden
            className="absolute inset-0 -z-10 hidden bg-linear-to-r from-background/85 via-background/60 to-transparent lg:block"
          />
        </>
      )}
      <div className="flex w-full flex-col items-start gap-4 px-4 py-8 sm:px-10 sm:py-10 lg:px-18 lg:pt-12 lg:pb-2">
        <Heading className="max-w-2xl font-heading text-5xl leading-none tracking-tight text-balance text-primary sm:text-6xl lg:text-7xl">
          {block.title}
        </Heading>
        {block.subtitle && (
          <p className="max-w-xl text-xl text-balance sm:text-2xl">
            {block.subtitle}
          </p>
        )}
        {block.text && (
          <Paragraphs
            text={block.text}
            className="max-w-md text-muted-foreground sm:text-lg"
          />
        )}
        {link && block.buttonLabel && (
          <Button asChild size="lg" className="mt-2 rounded-full">
            <Link href={link}>
              {block.buttonLabel}
              <ArrowRight data-icon="inline-end" aria-hidden />
            </Link>
          </Button>
        )}
        <TrustBadges className="mt-4" />
      </div>
    </section>
  );
};

export default Hero;
