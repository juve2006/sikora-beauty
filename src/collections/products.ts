import {
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type FieldHook,
  ValidationError,
} from 'payload';

import { editors, hasRole, isStaff, ownerField } from '@/lib/access';
import { aiDraftEndpoint } from './ai-draft-endpoint';
import { importEndpoints } from './import-endpoints';
import { revalidateStorefront } from './revalidate';
import { hasDaysIfMadeToOrder, hasInciSource, kopiyky } from '@/lib/validators';
import {
  AVAILABILITIES,
  REVIEWS,
  VOLUME_UNIT_LABELS,
  VOLUME_UNITS,
} from '@/lib/constants';
import { slugField } from './slug-field';

// Admin labels only: the storefront translates the values through messages/*.json.
export const availabilityLabels = {
  in_stock: 'В наявності',
  made_to_order: 'Під замовлення',
  out_of_stock: 'Немає в наявності',
};

const reviewLabels = {
  ai: 'Чернетка AI — перевірте',
  imported: 'Імпорт — перевірте',
  reviewed: 'Перевірено',
};

// Drafts skip field validation; these run when a product is published.
const rule = (ok: boolean, message: string) => ok || message;
const priceMessage = 'Вкажіть ціну: 1245 або 1245,50';
const saleMessage = 'Ціна зі знижкою має бути нижчою за ціну';
// 0 would give the product away: a discount ends by clearing the field.
const freeMessage =
  'Ціна зі знижкою — більше 0; щоб закінчити знижку, очистіть поле';
const saleError = (sale: number, price: number | null | undefined) =>
  sale <= 0 ? freeMessage : price != null && sale >= price ? saleMessage : null;

// Prices and availability are the owner's (GLOSSARY): the cosmetologist sees them, and a value she
// sends is dropped. Both are required on publishing, so her new product waits for the owner.
const ownerOnly = { create: ownerField, update: ownerField };
// Restoring a version skips the step that puts a dropped value back from the document, so the
// cosmetologist's restore would lose them and fail validation: she keeps the current ones. A
// collection hook, not a field one: Payload runs the fields at once, and the days' condition would
// read availability before a field hook put it back, skipping its check.
export const keepOnRestore: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  req,
}) => {
  if (!req.context.isRestoringVersion) return data;
  const dropped = (
    ['price', 'salePrice', 'availability', 'madeToOrderDays'] as const
  ).filter((name) => data[name] === undefined);
  return {
    ...data,
    ...Object.fromEntries(dropped.map((name) => [name, originalDoc?.[name]])),
  };
};

// Money is integer kopiyky in a draft too (RULES.md), where validation is skipped; a draft may only
// leave it empty.
const inKopiyky =
  (label: string, path: string): FieldHook =>
  ({ value, req }) => {
    if (value != null && !kopiyky.safeParse(value).success) {
      throw new ValidationError(
        { errors: [{ label, message: priceMessage, path }] },
        req.t,
      );
    }
    return value;
  };

// A discount is a price below the price (adr-20261217-a-discount-is-a-second-price): one at or above it would show a crossed-out
// price no lower than the one paid. Checked on every save, a draft's too, against the values this
// save leaves — the price list sends only the price.
export const saleBelowPrice: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  req,
}) => {
  const price = data.price === undefined ? originalDoc?.price : data.price;
  const sale =
    data.salePrice === undefined ? originalDoc?.salePrice : data.salePrice;
  const message = sale == null ? null : saleError(sale, price);
  if (message) {
    throw new ValidationError(
      { errors: [{ label: 'Ціна зі знижкою', message, path: 'salePrice' }] },
      req.t,
    );
  }
  return data;
};

// Payload checks `required` only in the locale being saved: a product written in English alone
// would be published with no Ukrainian name and show nameless at `/`.
const requireUkrainianName: CollectionBeforeChangeHook = async ({
  data,
  originalDoc,
  req,
}) => {
  if (data._status !== 'published' || req.locale === 'uk') return data;
  // Without `req`: given one, the Local API sets its locale to 'uk', and this save would then
  // write the English texts over the Ukrainian ones.
  const uk = originalDoc?.id
    ? await req.payload.findByID({
        collection: 'products',
        id: originalDoc.id,
        locale: 'uk',
        fallbackLocale: false,
        draft: true,
        depth: 0,
      })
    : null;
  if (!uk?.name?.trim()) {
    const message = 'Спершу заповніть назву українською: Локалізація → uk';
    throw new ValidationError(
      { errors: [{ label: 'Назва', message, path: 'name' }] },
      req.t,
    );
  }
  return data;
};

// An AI or imported draft is not published until a person has read it and marked it «Перевірено»
// (adr-20261028-reviewed-ai-content-drafts). An update that does not send the status — the owner's
// price list sends only the price — keeps the product's own.
export const requireReview: CollectionBeforeChangeHook = ({
  data,
  originalDoc,
  req,
}) => {
  const review = data.review === undefined ? originalDoc?.review : data.review;
  if (
    data._status === 'published' &&
    (review === 'ai' || review === 'imported')
  ) {
    const message = 'Прочитайте тексти і позначте «Перевірено»';
    throw new ValidationError(
      { errors: [{ label: 'Перевірка текстів', message, path: 'review' }] },
      req.t,
    );
  }
  return data;
};

export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: 'Товар', plural: 'Товари' },
  admin: {
    group: 'Каталог',
    useAsTitle: 'name',
    description:
      'Товар з’являється на сайті, коли заповнено «Наявність» (її ставить власник), стоїть «Перевірено» і він опублікований. ' +
      'Кілька одразу: виберіть галочками → «Редагувати» → поля «Наявність» і «Перевірка текстів» → «Опублікувати зміни».',
    defaultColumns: [
      'name',
      'brand',
      'categories',
      'price',
      'salePrice',
      'availability',
      'review',
      '_status',
    ],
    components: {
      beforeListTable: [
        '/components/admin/publish-count',
        '/components/admin/products-hint',
      ],
      edit: { beforeDocumentControls: ['/components/admin/published-at'] },
      // Drafts and the publication date rest on versions, so they stay on, without their tab: people
      // who run the store read it as a second copy of the product. /versions still opens by its URL.
      views: { edit: { versions: { tab: { condition: () => false } } } },
    },
  },
  // A product reaches the storefront only once published (RULES.md). The storefront reads with
  // `overrideAccess: false`: the Local API's default skips this rule and would return drafts.
  versions: { drafts: true },
  access: {
    read: ({ req }) =>
      isStaff(req.user) ? true : { _status: { equals: 'published' } },
    // Unstated, any session reads a draft through its version.
    readVersions: hasRole,
    ...editors,
  },
  hooks: {
    beforeChange: [
      keepOnRestore,
      saleBelowPrice,
      requireUkrainianName,
      requireReview,
    ],
    afterChange: [revalidateStorefront],
    afterDelete: [revalidateStorefront],
  },
  // The owner's «Імпорт» page: products from cosmetika.com.ua and prices in CSV; «Заповнити з AI».
  endpoints: [...importEndpoints, aiDraftEndpoint],
  fields: [
    {
      name: 'translate',
      type: 'ui',
      admin: {
        components: { Field: '/components/admin/translate-button' },
        disableListColumn: true,
      },
    },
    {
      name: 'name',
      type: 'text',
      label: 'Назва',
      localized: true,
      required: true,
    },
    slugField('name'),
    {
      type: 'row',
      fields: [
        {
          name: 'brand',
          type: 'relationship',
          relationTo: 'brands',
          label: 'Бренд',
          required: true,
        },
        {
          name: 'categories',
          type: 'relationship',
          relationTo: 'categories',
          label: 'Категорії',
          hasMany: true,
          required: true,
          filterOptions: { parent: { exists: true } },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'price',
          type: 'number',
          label: 'Ціна, грн',
          required: true,
          access: ownerOnly,
          admin: {
            components: {
              Field: '/components/admin/price-field',
              Cell: '/components/admin/price-cell',
            },
          },
          validate: (value: unknown) =>
            rule(kopiyky.safeParse(value).success, priceMessage),
          hooks: { beforeChange: [inKopiyky('Ціна', 'price')] },
        },
        {
          name: 'salePrice',
          type: 'number',
          label: 'Ціна зі знижкою, грн',
          access: ownerOnly,
          admin: {
            description:
              'Заповніть — на сайті ця ціна, а звичайна поруч закреслена; очистіть — знижки немає.',
            components: {
              Field: '/components/admin/price-field',
              Cell: '/components/admin/price-cell',
            },
          },
          // At publishing, beside the field; saleBelowPrice holds a draft and the price list to it.
          validate: (
            value: unknown,
            { siblingData }: { siblingData: { price?: number | null } },
          ) =>
            value == null ||
            (kopiyky.safeParse(value).success
              ? (saleError(value as number, siblingData.price) ?? true)
              : priceMessage),
          hooks: {
            beforeChange: [inKopiyky('Ціна зі знижкою', 'salePrice')],
          },
        },
        {
          name: 'volume',
          type: 'number',
          label: "Об'єм або кількість",
          min: 0,
        },
        {
          name: 'volumeUnit',
          type: 'select',
          label: 'Одиниця',
          // Pieces, unless someone or the name of an imported product says otherwise. With no volume
          // it shows nowhere: the storefront prints a unit only beside a number.
          defaultValue: 'pcs',
          options: VOLUME_UNITS.map((value) => ({
            value,
            label: VOLUME_UNIT_LABELS[value],
          })),
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'availability',
          type: 'select',
          label: 'Наявність',
          required: true,
          access: ownerOnly,
          options: AVAILABILITIES.map((value) => ({
            value,
            label: availabilityLabels[value],
          })),
        },
        {
          name: 'madeToOrderDays',
          type: 'number',
          label: 'Днів до відправки',
          access: ownerOnly,
          admin: {
            condition: (_, sibling) => sibling.availability === 'made_to_order',
          },
          validate: (
            value: unknown,
            { siblingData }: { siblingData: { availability?: string } },
          ) =>
            rule(
              hasDaysIfMadeToOrder({ ...siblingData, madeToOrderDays: value }),
              'Вкажіть від 1 до 90 днів',
            ),
        },
      ],
    },
    {
      name: 'images',
      type: 'upload',
      relationTo: 'media',
      label: 'Фото',
      hasMany: true,
      admin: { description: 'Перше фото — головне.' },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Опис',
          fields: [
            {
              name: 'aiDraft',
              type: 'ui',
              admin: {
                components: { Field: '/components/admin/ai-draft' },
                disableListColumn: true,
              },
            },
            {
              name: 'shortDescription',
              type: 'textarea',
              label: 'Короткий опис',
              localized: true,
            },
            {
              name: 'purpose',
              type: 'textarea',
              label: 'Призначення та очікуваний косметичний ефект',
              localized: true,
            },
            {
              name: 'actives',
              type: 'array',
              label: 'Активні компоненти',
              labels: { singular: 'Компонент', plural: 'Компоненти' },
              fields: [
                {
                  name: 'name',
                  type: 'text',
                  label: 'Компонент',
                  localized: true,
                  required: true,
                },
                {
                  name: 'role',
                  type: 'textarea',
                  label: 'Його роль',
                  localized: true,
                },
              ],
            },
            {
              name: 'howToUse',
              type: 'textarea',
              label: 'Спосіб застосування',
              localized: true,
            },
            {
              name: 'warnings',
              type: 'textarea',
              label: 'Застереження',
              localized: true,
            },
          ],
        },
        {
          label: 'Склад INCI',
          fields: [
            {
              name: 'inci',
              type: 'textarea',
              label: 'Склад INCI',
              admin: {
                description:
                  'Лише скопійований з упаковки, сайту бренду чи від дистриб’ютора.',
              },
            },
            {
              name: 'inciSource',
              type: 'text',
              label: 'Джерело INCI',
              admin: {
                description:
                  'Звідки скопійовано: «упаковка», посилання на сторінку бренду…',
              },
              validate: (
                value: unknown,
                { siblingData }: { siblingData: { inci?: string | null } },
              ) =>
                rule(
                  hasInciSource({ inci: siblingData.inci, inciSource: value }),
                  'Вкажіть, звідки скопійовано склад',
                ),
            },
          ],
        },
        {
          label: 'Шкіра',
          fields: [
            {
              name: 'skinTypes',
              type: 'relationship',
              relationTo: 'skin-types',
              label: 'Типи шкіри',
              hasMany: true,
            },
            {
              name: 'skinConditions',
              type: 'relationship',
              relationTo: 'skin-conditions',
              label: 'Стани шкіри',
              hasMany: true,
            },
            {
              name: 'skinConcerns',
              type: 'relationship',
              relationTo: 'skin-concerns',
              label: 'Потреби шкіри',
              hasMany: true,
            },
          ],
        },
      ],
    },
    {
      name: 'related',
      type: 'relationship',
      relationTo: 'products',
      label: 'Супутні товари',
      hasMany: true,
      filterOptions: ({ id }) => (id ? { id: { not_equals: id } } : true),
    },
    {
      name: 'review',
      type: 'select',
      label: 'Перевірка текстів',
      defaultValue: 'reviewed',
      options: REVIEWS.map((value) => ({ value, label: reviewLabels[value] })),
      admin: {
        position: 'sidebar',
        // Cleared, it would read as a product from before the statuses and publish unread.
        isClearable: false,
        description:
          'Перш ніж позначити «Перевірено», прочитайте тексти обома мовами: лише косметичний ' +
          'ефект — без хвороб, лікування, гарантій і «назавжди»; активні компоненти й ' +
          'застереження — як у матеріалі бренду; склад INCI — лише з джерела.',
      },
    },
    {
      name: 'claims',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/claims-warning' },
        disableListColumn: true,
      },
    },
    {
      type: 'collapsible',
      label: 'Добірки',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'isNew', type: 'checkbox', label: 'Новинка' },
        { name: 'isBestseller', type: 'checkbox', label: 'Бестселер' },
        { name: 'isSet', type: 'checkbox', label: 'Набір або комплект' },
        {
          name: 'isMini',
          type: 'checkbox',
          label: 'Мініатюра або travel-формат',
        },
      ],
    },
  ],
};
