import type {
  Block,
  Condition,
  TextField,
  TextareaField,
  UploadField,
} from 'payload';

import { internalPath } from '@/lib/validators';

// What a page is built from, in the order the admin sets; one order for both languages, the texts
// localized.

const title: TextField = {
  name: 'title',
  type: 'text',
  label: 'Заголовок',
  localized: true,
  required: true,
};
const text: TextareaField = {
  name: 'text',
  type: 'textarea',
  label: 'Текст',
  localized: true,
  admin: { description: 'Абзаци — через порожній рядок.' },
};
const image: UploadField = {
  name: 'image',
  type: 'upload',
  relationTo: 'media',
  label: 'Фото',
};

// A field shown, and asked for, only while its block's other field has this value: Payload skips the
// checks of a field whose condition fails, `required` among them.
const when =
  (name: string, value: string): Condition =>
  (_, siblingData) =>
    siblingData?.[name] === value;

export const pageBlocks: Block[] = [
  {
    slug: 'hero',
    labels: { singular: 'Головний банер', plural: 'Головні банери' },
    fields: [
      {
        ...title,
        required: false,
        admin: {
          description:
            'Без заголовка банер — лише фото, ціле й без тексту поверх: для готової картинки, де текст уже є; «Куди веде кнопка» тоді веде весь банер.',
        },
        // A banner shows its title or its photo; with neither it would be empty.
        validate: (
          value: string | null | undefined,
          { siblingData }: { siblingData: { image?: unknown } },
        ) =>
          Boolean(value || siblingData.image) || 'Потрібен заголовок або фото',
      },
      {
        name: 'subtitle',
        type: 'text',
        label: 'Підзаголовок',
        localized: true,
      },
      text,
      {
        ...image,
        admin: {
          description:
            'З заголовком — фоном на всю ширину банера, текст на його лівій частині (на телефоні фото над текстом); без заголовка — ціле, без тексту поверх. Усі банери сторінки — один слайдер на місці першого, слайди в порядку блоків.',
        },
      },
      {
        ...image,
        name: 'mobileImage',
        label: 'Фото для телефона',
        admin: {
          description:
            'Необов’язково. На телефоні (вужче 640 px) замість фото вище — ціле, у своїх пропорціях, наприклад квадрат 1080×1080.',
        },
      },
      {
        type: 'row',
        fields: [
          {
            name: 'buttonLabel',
            type: 'text',
            label: 'Текст кнопки',
            localized: true,
          },
          {
            name: 'buttonLink',
            type: 'text',
            label: 'Куди веде кнопка',
            admin: {
              description: 'Сторінка магазину, наприклад /catalog/face',
            },
            validate: (value: string | null | undefined) =>
              !value ||
              internalPath.safeParse(value).success ||
              'Лише сторінка цього магазину: адреса починається з /',
          },
        ],
      },
    ],
  },
  {
    slug: 'products',
    // GraphQL names a block's type after its slug: `Products` is the products collection's.
    interfaceName: 'ProductsBlock',
    labels: { singular: 'Товари', plural: 'Товари' },
    fields: [
      title,
      {
        name: 'look',
        type: 'select',
        label: 'Вигляд',
        required: true,
        defaultValue: 'cards',
        options: [
          { value: 'cards', label: 'Картки' },
          { value: 'shelf', label: 'Полиця' },
          { value: 'showcase', label: 'Вітрина' },
        ],
        admin: {
          description:
            'Полиця — упаковки без фону в ряд, з назвою, ціною й кошиком. Вітрина — велика полиця з текстом і кнопкою, під упаковкою лише бренд і ціна. На обох — тільки товари в наявності; якщо їх немає, блок не показується.',
        },
      },
      {
        name: 'tone',
        type: 'select',
        label: 'Тло',
        required: true,
        defaultValue: 'page',
        options: [
          { value: 'page', label: 'Як сторінка' },
          { value: 'tint', label: 'Світла полиця' },
          { value: 'highlight', label: 'Акцент' },
        ],
        admin: {
          condition: when('look', 'shelf'),
          description:
            'Кольори полиці й акценту — у «Сторінки → Кольори сайту».',
        },
      },
      {
        ...text,
        admin: {
          condition: when('look', 'showcase'),
          description: 'Необов’язково. Кілька слів поруч із заголовком.',
        },
      },
      {
        name: 'collection',
        type: 'select',
        label: 'Які товари',
        required: true,
        options: [
          { value: 'new', label: 'Новинки' },
          { value: 'bestsellers', label: 'Бестселери' },
          { value: 'sets', label: 'Набори' },
          { value: 'minis', label: 'Мініатюри' },
          { value: 'category', label: 'Зона або категорія' },
          { value: 'brand', label: 'Бренд' },
        ],
      },
      {
        name: 'category',
        type: 'relationship',
        relationTo: 'categories',
        label: 'Зона або категорія',
        required: true,
        admin: {
          condition: when('collection', 'category'),
          description:
            'На полиці й вітрині бренди чергуються, найновіше кожного — першим; у картках — найновіші товари.',
        },
      },
      {
        name: 'brand',
        type: 'relationship',
        relationTo: 'brands',
        label: 'Бренд',
        required: true,
        admin: { condition: when('collection', 'brand') },
      },
      {
        name: 'limit',
        type: 'number',
        label: 'Скільки показати',
        required: true,
        defaultValue: 4,
        min: 4,
        max: 12,
      },
    ],
  },
  {
    slug: 'skinType',
    // GraphQL names a block's type after its slug: `SkinType` is the skin types collection's.
    interfaceName: 'SkinTypeBlock',
    labels: { singular: 'Тип шкіри', plural: 'Типи шкіри' },
    fields: [
      {
        ...title,
        admin: {
          description:
            'Під заголовком — кнопки типів шкіри, а нижче догляд для вибраного: на кожен крок із «Каталог → Підбір догляду» один товар у наявності. Товари сайт добирає сам за їхнім типом шкіри; якщо показати нічого, блок не показується.',
        },
      },
      {
        ...text,
        admin: { description: 'Необов’язково. Кілька слів під заголовком.' },
      },
    ],
  },
  {
    slug: 'tiles',
    labels: { singular: 'Плитки', plural: 'Плитки' },
    fields: [
      title,
      {
        name: 'source',
        type: 'select',
        label: 'Що показати',
        required: true,
        options: [
          { value: 'zones', label: 'Зони' },
          { value: 'concerns', label: 'Потреби шкіри' },
          { value: 'types', label: 'Типи шкіри' },
        ],
      },
    ],
  },
  {
    slug: 'brands',
    // GraphQL names a block's type after its slug: `Brands` is the brands collection's.
    interfaceName: 'BrandsBlock',
    labels: { singular: 'Бренди', plural: 'Бренди' },
    fields: [
      {
        ...title,
        admin: {
          description:
            'Назви брендів, у яких є опублікований товар, і скільки в кожного товарів. Логотипи — на сторінці «Бренди».',
        },
      },
    ],
  },
  {
    slug: 'posts',
    // GraphQL names a block's type after its slug: `Posts` is the posts collection's.
    interfaceName: 'PostsBlock',
    labels: { singular: 'Блог', plural: 'Блог' },
    fields: [
      {
        ...title,
        admin: {
          description:
            'Три останні записи блогу і посилання на всі; без опублікованих записів блок не показується.',
        },
      },
    ],
  },
  {
    slug: 'consultation',
    labels: { singular: 'Консультація', plural: 'Консультації' },
    fields: [title, text],
  },
  {
    slug: 'text',
    labels: { singular: 'Текст', plural: 'Тексти' },
    fields: [title, { ...text, required: true }, image],
  },
];
