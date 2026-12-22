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
import type { SiteColour } from '@/payload-types';

// The four colours the whole storefront is mixed from (src/lib/palette.ts), picked by the owner: it is
// her request, and the store's look must not change by accident (tasks site-colours, shelf-colours).
// Anyone reads them, as every page does; an empty field is the store's own colour. Saved, they reach
// every page at once through the layout's revalidation.
const normalise = ({ value }: { value?: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() || null : value;

const isColour = (value: unknown) =>
  !value || hexColour.safeParse(value).success;

const NOT_A_COLOUR = `Вкажіть колір як ${STORE_COLOURS.primary}: решітка й шість знаків 0–9, a–f`;

const colour: TextFieldSingleValidation = (value) =>
  isColour(value) || NOT_A_COLOUR;

// Text that would be hard to read is refused on save, all the colours taken together; the message
// lands on the main colour, which most pairs depend on. Another malformed colour is its own field's
// error.
const readable: TextFieldSingleValidation = (value, { siblingData }) => {
  const { background, shelf, highlight } = siblingData as Partial<SiteColour>;
  if (!isColour(value)) return NOT_A_COLOUR;
  if (![background, shelf, highlight].every(isColour)) return true;
  const problems = illegible(
    palette(withStoreColours({ primary: value, background, shelf, highlight })),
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
        description: 'Шапка, підвал, кнопки, посилання, другорядний текст.',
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
        description:
          'Тло сторінок; ним же написано текст шапки, підвалу й кнопок.',
        placeholder: STORE_COLOURS.background,
        components: { Field: '/components/admin/colour-field' },
      },
      hooks: { beforeValidate: [normalise] },
      validate: colour,
    },
    {
      name: 'shelf',
      type: 'text',
      label: 'Колір полиць',
      admin: {
        description:
          'Тло під товарами на полицях і вітрині (блок «Товари»), під кроками блоку «Тип шкіри» та в блоці «Консультація», світліші відтінки сайт підбирає сам.',
        placeholder: STORE_COLOURS.shelf,
        components: { Field: '/components/admin/colour-field' },
      },
      hooks: { beforeValidate: [normalise] },
      validate: colour,
    },
    {
      name: 'highlight',
      type: 'text',
      label: 'Акцент',
      admin: {
        description:
          'Верхня смуга, тло полиці, якій вибрано «Акцент», кнопки й вибраний тип у блоці «Тип шкіри».',
        placeholder: STORE_COLOURS.highlight,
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
