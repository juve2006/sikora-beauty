import Image from 'next/image';
import NoPhoto from '@/components/shared/product/no-photo';
import type { ShelfProduct } from '@/types';

// A product as it stands on a shelf, `width` px wide at most: its cut-out, or its ordinary photo on a
// white tile while it has none. `alt` is empty where the name is printed beside it.
const ProductPack = ({
  product: { card, cutout },
  width,
  alt,
}: {
  product: ShelfProduct;
  width: number;
  alt: string;
}) => {
  if (cutout)
    return (
      <Image
        src={cutout.url}
        alt={alt}
        width={Math.round(width)}
        height={Math.round((width * cutout.height) / cutout.width)}
        className="h-auto w-full"
      />
    );
  // See-through: its words take the shelf's own text colour.
  if (!card.photo)
    return (
      <>
        <span className="sr-only">{alt}</span>
        <NoPhoto className="rounded-b-none bg-transparent text-center" />
      </>
    );
  return (
    <div className="relative aspect-photo overflow-hidden rounded-t-xl bg-photo">
      <Image
        src={card.photo.url}
        alt={alt}
        fill
        sizes={`${width}px`}
        className="object-contain"
      />
    </div>
  );
};

export default ProductPack;
