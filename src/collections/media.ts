import { setTimeout } from 'node:timers/promises';
import type {
  BaseFilter,
  CollectionBeforeChangeHook,
  CollectionConfig,
  Where,
} from 'payload';
import { editors, servedOrStaff } from '@/lib/access';
import { CUTOUT_INFIX } from '@/lib/constants';
import { seeThroughCutout } from '@/lib/photo-cutout';
import { nameStart } from '@/lib/upload-names';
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

// A photo with no background of its own stands on a shelf as it is. After `dropStaleCutout`, so a
// cropped or replaced one gets a new cut-out. The save does not fail over it, nor wait long: it holds a
// database client meanwhile. Without `req`, which the Local API would give the cut-out's file.
export const fillSeeThroughCutout: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  req: { file, locale, payload },
}) => {
  if (
    !file ||
    data.cutout ||
    file.mimetype === 'image/svg+xml' ||
    file.name.includes(CUTOUT_INFIX)
  )
    return data;
  try {
    const cut = await seeThroughCutout(file.tempFilePath || file.data);
    if (!cut) return data;
    const made = await Promise.race([
      payload.create({
        collection: 'media',
        locale: locale && locale !== 'all' ? locale : undefined,
        depth: 0,
        data: { alt: data.alt ?? originalDoc?.alt },
        file: {
          data: cut,
          mimetype: 'image/webp',
          name: `${nameStart(file.name)}${CUTOUT_INFIX}auto.webp`,
          size: cut.length,
        },
        context: { disableRevalidate: true },
      }),
      setTimeout(20_000, null, { ref: false }),
    ]);
    if (!made) throw new Error('the storage has not answered for 20 s');
    data.cutout = made.id;
  } catch (err) {
    payload.logger.error({ err, msg: 'A photo is saved without a cut-out' });
  }
  return data;
};

// Cut-outs are seen in their photo's card only: in the list and the picker one could go into a product's
// gallery. Those made for the owner are known by their name, also once parted from the photo; the
// owner's own, a few, by the photo that has them.
export const withoutCutouts: BaseFilter = async ({ req }) => {
  // Unlike `like`, Payload's `not_like` takes the pattern as it is.
  const notMadeForOwner = { not_like: `%${CUTOUT_INFIX}%` };
  const { docs } = await req.payload.find({
    collection: 'media',
    where: {
      and: [
        { cutout: { exists: true } },
        { 'cutout.filename': notMadeForOwner },
      ],
    },
    select: { cutout: true },
    pagination: false,
    depth: 0,
    req,
  });
  const own = docs.flatMap(({ cutout }) => idOf(cutout) ?? []);
  const where: Where[] = [{ filename: notMadeForOwner }];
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
  hooks: {
    ...storefrontHooks,
    beforeChange: [dropStaleCutout, fillSeeThroughCutout],
  },
  // No focal point: nothing reads one, and changing it re-uploaded the whole file.
  upload: { mimeTypes: ['image/*'], focalPoint: false },
  fields: [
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
          'Товар без фону для кольорових полиць. Без нього товар стоїть на білій плитці. Свій файл обріжте впритул до товару: розмір на полиці рахується за краями картинки. Коли фото обрізають або замінюють, поле очищується. Якщо фото вже з прозорим фоном, поле заповнюється без вас.',
      },
    },
  ],
};
