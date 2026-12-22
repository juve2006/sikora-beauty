import type {
  BaseFilter,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Where,
} from 'payload';
import { editors, servedOrStaff } from '@/lib/access';
import { CUTOUT_INFIX } from '@/lib/constants';
import { storefrontHooks } from './revalidate';

type Relation = number | { id: number } | null | undefined;
const idOf = (value: Relation) =>
  typeof value === 'object' ? (value?.id ?? null) : value;

// A cropped or replaced photo no longer shows what its cut-out does, and the shelf would keep the old
// one. Payload keeps the file's name on a crop, so the file of the save tells, not the name. A cut-out
// put there in the same save stays.
export const dropStaleCutout: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  req,
}) => {
  const before = idOf(originalDoc?.cutout);
  const kept = data.cutout === undefined || idOf(data.cutout) === before;
  if (before && kept && req.file) data.cutout = null;
  return data;
};

// Cut-outs are seen in their photo's card only: in the list and the picker one could go into a product's
// gallery. The script's (src/db/photo-cutouts.ts) are known by their name, also once parted from the
// photo; the owner's own, a few, by the photo that has them.
export const withoutCutouts: BaseFilter = async ({ req }) => {
  // Unlike `like`, Payload's `not_like` takes the pattern as it is.
  const notScripts = { not_like: `%${CUTOUT_INFIX}%` };
  const { docs } = await req.payload.find({
    collection: 'media',
    where: {
      and: [{ cutout: { exists: true } }, { 'cutout.filename': notScripts }],
    },
    select: { cutout: true },
    pagination: false,
    depth: 0,
    req,
  });
  const own = docs.flatMap(({ cutout }) => idOf(cutout) ?? []);
  const where: Where[] = [{ filename: notScripts }];
  if (own.length) where.push({ id: { not_in: own } });
  return { and: where };
};

// Stored in Vercel Blob on Vercel (payload.config.ts), on the local disk without its token.
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Фото', plural: 'Фото' },
  admin: {
    group: 'Каталог',
    baseFilter: withoutCutouts,
  },
  access: { read: servedOrStaff, ...editors },
  hooks: { ...storefrontHooks, beforeChange: [dropStaleCutout] },
  // No focal point: nothing reads one, and changing it re-uploaded the whole file.
  upload: { mimeTypes: ['image/*'], focalPoint: false },
  fields: [
    {
      name: 'markPreview',
      type: 'ui',
      admin: {
        components: { Field: '/components/admin/mark-preview' },
        disableListColumn: true,
      },
    },
    {
      name: 'alt',
      type: 'text',
      label: 'Що на фото (для незрячих і пошуку)',
      localized: true,
      required: true,
    },
    {
      name: 'cutout',
      type: 'upload',
      relationTo: 'media',
      label: 'Фото без фону',
      admin: {
        description:
          'Товар без фону для кольорових полиць. Без нього товар стоїть на білій плитці. Свій файл обріжте впритул до товару: розмір на полиці рахується за краями картинки. Коли фото обрізають або замінюють, поле очищується.',
      },
    },
  ],
};
