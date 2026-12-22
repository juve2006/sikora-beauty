import { cn } from 'cn';
import { ArrowRight } from 'lucide-react';
import type { CSSProperties } from 'react';
import { getImageProps } from 'next/image';
import Paragraphs from './paragraphs';
import TrustBadges from './trust-badges';
import { internalPath } from '@/lib/validators';
import type { Media } from '@/payload-types';
import type { BlockOf } from '@/types';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

const SIZES = '(min-width: 1440px) 1440px, 100vw';
// Below sm a banner shows its phone photo, when it has one: sm's own bound, so no zoomed width falls between.
const PHONE = '(width < 40rem)';

const media = (value: number | Media | null | undefined) =>
  typeof value === 'object' && value?.url ? value : undefined;

// The banner's photo and, on a phone, its phone photo (art direction: next/image has no <picture>).
// `cover` fills the box it stands in; otherwise the photo stands whole, in its own proportions.
const BannerPhoto = ({
  photo,
  phone,
  cover,
  first,
}: {
  photo: Media;
  phone?: Media;
  cover: boolean;
  first: boolean;
}) => {
  const props = (image: Media) =>
    getImageProps({
      src: image.url!,
      alt: photo.alt,
      sizes: SIZES,
      priority: first,
      ...(cover
        ? { fill: true }
        : { width: image.width ?? 1440, height: image.height ?? 576 }),
    }).props;
  const { className, ...img } = props(photo);
  const phoneProps = phone && props(phone);
  return (
    <picture>
      {phoneProps && (
        <source
          media={PHONE}
          srcSet={phoneProps.srcSet}
          sizes={phoneProps.sizes}
          width={phoneProps.width}
          height={phoneProps.height}
        />
      )}
      <img
        {...img}
        alt={photo.alt}
        // getImageProps' priority only drops lazy loading; a preload would fetch the wrong source on a phone.
        fetchPriority={first ? 'high' : undefined}
        className={cn(
          className,
          cover ? 'object-cover' : 'block h-auto w-full',
        )}
      />
    </picture>
  );
};

// A page's opening, as the client's mockup has it: from lg the photo across the column behind the
// text, which stands on its left over a fade of the page's colour, so any photo keeps it legible in
// both themes; on a phone or a tablet the photo whole across the screen above the text, which would
// cover the photo's middle, its subject (the client's ask, 2026-12). The page's h1 when it comes
// first, a subtitle, a text, a button to a page of this store and the store's three promises.
// Without a photo it stands on the muted surface; in a slider it fills the tallest slide's height.
// Without a title it is the client's finished picture, its text drawn in: the photo whole, nothing
// over it, the whole banner the button's link. A phone photo, when given, takes the photo's place
// below sm, since a wide picture's text is too small on a phone
// (adr-20261217-banner-photo-above-text-below-lg).
const Hero = ({ block, first }: { block: BlockOf<'hero'>; first: boolean }) => {
  const Heading = first ? 'h1' : 'h2';
  const photo = media(block.image);
  const phone = media(block.mobileImage);
  const ratio =
    phone?.width && phone.height
      ? `${phone.width} / ${phone.height}`
      : undefined;
  // Checked on save; checked again, as an href.
  const link = internalPath.safeParse(block.buttonLink).data;
  if (!block.title) {
    if (!photo) return null;
    const picture = (
      <BannerPhoto photo={photo} phone={phone} cover={false} first={first} />
    );
    return (
      <section className="flex h-full items-center bg-muted">
        {first && <h1 className="sr-only">{photo.alt}</h1>}
        {link ? (
          <Link
            href={link}
            className="block w-full outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
          >
            {picture}
          </Link>
        ) : (
          <div className="w-full">{picture}</div>
        )}
      </section>
    );
  }
  return (
    <section className="relative isolate flex h-full min-h-104 flex-col justify-center overflow-hidden bg-muted lg:flex-row lg:items-center">
      {photo && (
        <>
          <div
            style={ratio ? ({ '--phone': ratio } as CSSProperties) : undefined}
            className={cn(
              'relative w-full sm:aspect-video lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto',
              ratio ? 'aspect-(--phone)' : 'aspect-4/3',
            )}
          >
            <BannerPhoto photo={photo} phone={phone} cover first={first} />
          </div>
          <div
            aria-hidden
            className="absolute inset-0 -z-10 hidden bg-linear-to-r from-background/85 via-background/60 to-transparent lg:block"
          />
        </>
      )}
      <div className="flex w-full flex-col items-start gap-4 px-4 py-8 sm:px-10 sm:py-10 lg:px-18 lg:pt-12 lg:pb-2">
        <Heading className="max-w-2xl font-heading text-5xl leading-none font-medium tracking-tighter text-balance text-primary sm:text-6xl lg:text-7xl">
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
