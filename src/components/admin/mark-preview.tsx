import type { UIFieldServerComponent } from 'payload';
import MarkToggle from '@/components/admin/mark-toggle';
import { productPhotos } from '@/lib/product-page';
import type { Media } from '@/payload-types';
import './mark-preview.css';

// On a photo's page: the photo as its file is and as a shopper sees it, under the Photo Mark
// (src/lib/watermark.ts). Only a product's photo is marked, so a photo no product holds — a draft's
// counted too, as it is marked once published — gets the note alone.
const MarkPreview: UIFieldServerComponent = async ({ data, payload }) => {
  const photo = data as Partial<Media> | undefined;
  if (!photo?.id || !photo.url || !photo.filename) return null;
  const { docs } = await payload.find({
    collection: 'products',
    where: { images: { in: [photo.id] } },
    draft: true,
    depth: 0,
    limit: 1,
  });
  if (!docs.length)
    return (
      <p className="mark-preview__note">
        Це фото не використовується в товарі — знака на сайті немає.
      </p>
    );
  const [marked] = productPhotos([photo as Media]);
  return <MarkToggle file={photo.url} marked={marked.url} />;
};

export default MarkPreview;
