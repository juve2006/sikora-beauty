import type { GlobalConfig, TextFieldSingleValidation } from 'payload';

import { revalidateStorefront } from '@/collections/revalidate';
import { isOwner } from '@/lib/access';
import {
  illegible,
  palette,
  STORE_COLOURS,
  withStoreColours,
} from '@/lib/palette';
import { hexColour } from '@/lib/validators';

// The two colours the whole storefront is mixed from (src/lib/palette.ts), picked by the owner: it is
// her request, and the store's look must not change by accident (task site-colours). Anyone reads
// them, as every page does; an empty field is the store's own colour. Saved, they reach every page at
// once through the layout's revalidation.
const normalise = ({ value }: { value?: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() || null : value;

const isColour = (value: unknown) =>
  !value || hexColour.safeParse(value).success;

const NOT_A_COLOUR =
  'Вкажіть колір як #596653: решітка й шість знаків 0–9, a–f';

const colour: TextFieldSingleValidation = (value) =>
  isColour(value) || NOT_A_COLOUR;

// Text that would be hard to read is refused on save, both colours taken together; the message lands
// on the main colour, which most pairs depend on. A malformed background is its own field's error.
const readable: TextFieldSingleValidation = (value, { siblingData }) => {
  const { background } = siblingData as { background?: string | null };
  if (!isColour(value)) return NOT_A_COLOUR;
  if (!isColour(background)) return true;
  const problems = illegible(
    palette(withStoreColours({ primary: value, background })),
  );
  return problems.length ? problems.join('. ') : true;
};

export const SiteColours: GlobalConfig = {
  slug: 'site-colours',
  label: 'Кольори сайту',
  admin: {
    group: 'Сторінки',
    description:
      'Решту кольорів — текст, картки, рамки, темну тему — сайт підбирає сам. Порожнє поле — колір магазину.',
  },
  access: { read: () => true, update: isOwner },
  hooks: { afterChange: [revalidateStorefront] },
  fields: [
    {
      name: 'primary',
      type: 'text',
      label: 'Основний колір',
      admin: {
        description: 'Верхня смуга, кнопки, посилання, другорядний текст.',
        placeholder: STORE_COLOURS.primary,
        components: { Field: '/components/admin/colour-field' },
      },
      hooks: { beforeValidate: [normalise] },
      validate: readable,
    },
    {
      name: 'background',
      type: 'text',
      label: 'Колір фону',
      admin: {
        description: 'Тло сторінок; на ньому ж текст верхньої смуги й кнопок.',
        placeholder: STORE_COLOURS.background,
        components: { Field: '/components/admin/colour-field' },
      },
      hooks: { beforeValidate: [normalise] },
      validate: colour,
    },
    {
      type: 'ui',
      name: 'preview',
      admin: { components: { Field: '/components/admin/colours-preview' } },
    },
  ],
};
