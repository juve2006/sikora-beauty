import { z } from 'zod';

import {
  AVAILABILITIES,
  CART_LINES,
  CART_QUANTITY_MAX,
  CHECKOUT_PAYMENTS,
  FAVORITES_LIMIT,
  RESERVED_SLUGS,
  ROLES,
  SORTS,
} from '@/lib/constants';
import { HEX_COLOUR } from '@/lib/palette';
import { routing } from '@/i18n/routing';
import { parseHryvnias } from '@/lib/utils';
import type { AccountField } from '@/types';

// The boundary of every input from outside (RULES.md): the admin's fields, a list's URL, an import,
// a shopper's form.

export const kopiyky = z.number().int().min(0);
export const madeToOrderDays = z.number().int().min(1).max(90);

type Product = {
  availability?: string | null;
  madeToOrderDays?: unknown;
  inci?: string | null;
  inciSource?: unknown;
};

export const hasDaysIfMadeToOrder = (product: Product) =>
  product.availability !== 'made_to_order' ||
  madeToOrderDays.safeParse(product.madeToOrderDays).success;

// INCI is copied from a source, never generated: the source is recorded with it (RULES.md).
export const hasInciSource = (product: Product) =>
  !product.inci?.trim() ||
  (typeof product.inciSource === 'string' && product.inciSource.trim() !== '');

export const productRules = z
  .object({
    price: kopiyky,
    availability: z.enum(AVAILABILITIES),
    madeToOrderDays: madeToOrderDays.nullish(),
    inci: z.string().nullish(),
    inciSource: z.string().nullish(),
  })
  .superRefine((product, ctx) => {
    if (!hasDaysIfMadeToOrder(product)) {
      ctx.addIssue({
        code: 'custom',
        path: ['madeToOrderDays'],
        message: 'days are required',
      });
    }
    if (!hasInciSource(product)) {
      ctx.addIssue({
        code: 'custom',
        path: ['inciSource'],
        message: 'INCI needs its source',
      });
    }
  });

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
// `?type=dry,oily` or `?type=dry&type=oily`; what is not a slug is dropped.
const slugs = z.preprocess(
  (value) => (Array.isArray(value) ? value.join(',') : value),
  z
    .string()
    .catch('')
    .transform((value) => [
      ...new Set(value.split(',').filter((slug) => /^[a-z0-9-]+$/.test(slug))),
    ]),
);

// A catalog list's URL parameters. A broken value is ignored, never an error: these links get
// shared, cut and edited by hand.
export const listingParams = z.object({
  type: slugs,
  condition: slugs,
  concern: slugs,
  brand: slugs,
  sort: z.preprocess(first, z.enum(SORTS).optional().catch(undefined)),
  page: z.preprocess(first, z.coerce.number().int().min(1).catch(1)),
});

// An address on cosmetika.com.ua: the server fetches it, so an answer never sends the server elsewhere.
// The slash ends the host, so no port, user or longer name gets past it.
export const cosmetikaUrl = z
  .string()
  .startsWith('https://www.cosmetika.com.ua/');

// A cosmetika.com.ua product: only the fields the import reads; the rest of the answer is ignored.
export const cosmetikaProduct = z.object({
  id: z.number().int(),
  link: cosmetikaUrl,
  title: z.object({ rendered: z.string().min(1) }),
  content: z.object({ rendered: z.string() }),
  _embedded: z.object({
    'wp:term': z.array(
      z.array(z.object({ taxonomy: z.string(), name: z.string() })),
    ),
  }),
});

// The offer in the JSON-LD of a product's page. A sale adds the list price, marked with `priceType`.
export const cosmetikaOffer = z.object({
  offers: z
    .array(
      z.object({
        priceSpecification: z.array(
          z.object({
            price: z.string().regex(/^\d+\.\d{2}$/),
            priceCurrency: z.literal('UAH'),
            priceType: z.string().optional(),
          }),
        ),
      }),
    )
    .min(1),
});

// A page of cosmetika's answer: outside input too, its page count bounds the loop that reads them.
export const storePage = z.object({
  items: z.array(z.unknown()),
  pages: z.coerce.number().int().min(1).max(10),
});

// A portion of the import the admin page sends: a few cosmetika ids at a time.
export const importPortion = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(5),
});

// «Заповнити з AI»: a product's name and its brand's material, pasted by a person.
export const aiDraftRequest = z.object({
  name: z.string().trim().min(1, 'Спершу вкажіть назву товару').max(300),
  material: z
    .string()
    .trim()
    .min(100, 'Вставте щонайменше кілька речень матеріалу бренду')
    .max(30_000, 'Матеріал задовгий: вставте лише про цей товар'),
});

// What the model drafts from that material. No INCI: it is copied from a source, never generated
// (RULES.md), so the answer has nowhere to put one.
export const aiDraft = z.object({
  shortDescription: z.string(),
  purpose: z.string(),
  actives: z.array(z.object({ name: z.string(), role: z.string() })),
  howToUse: z.string(),
  warnings: z.string(),
});

// `npm run brand-texts`'s files: a brand page's text, saved by the script or downloaded by the
// developer's own browser, and the draft written from it.
export const brandPage = z.object({
  url: z.url(),
  text: z.string().trim().min(1, 'порожня сторінка'),
});
export const brandDraft = z.object({ url: z.url(), draft: aiDraft });
// The pages the developer's browser downloads at once, by product slug.
export const brandPages = z.record(z.string(), brandPage);
// A page's variants with the photo each shows, as the developer's browser reads them.
export const brandPhotos = z.object({
  url: z.url(),
  variants: z
    .array(z.object({ url: z.url(), image: z.string() }))
    .min(1, 'немає варіантів'),
});
export const brandPhotoPages = z.record(z.string(), brandPhotos);
// `npm run brand-products`'s files: a new product as its brand's site shows it, its price the
// regular one in hryvnias (totispharma shows none), its photos the site's, first the main one.
export const foundProduct = z.object({
  url: z.url(),
  brand: z.string(),
  name: z.string().trim().min(1, 'без назви'),
  price: z.number().positive().optional(),
  photos: z.array(z.url()),
  volume: z.string().optional(),
  text: z.string().trim().min(1, 'порожня сторінка'),
});
export const foundProducts = z.record(z.string(), foundProduct);
// What a Shopify shop's products.json gives, of what we take.
export const shopifyProducts = z.object({
  products: z.array(
    z.object({
      handle: z.string(),
      title: z.string(),
      body_html: z.string().nullable(),
      variants: z
        .array(
          z.object({
            title: z.string(),
            price: z.string(),
            compare_at_price: z.string().nullable(),
          }),
        )
        .min(1),
      images: z.array(z.object({ src: z.url() })),
    }),
  ),
});

// A row of the owner's price list.
// The CSVs of the brand-site scripts, corrected by hand before anything is written: a cell that is not
// what it should be stops the run before its first write.
const positive = (message: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) => value === '' || Number(value.replace(',', '.')) > 0,
      message,
    )
    .transform((value) =>
      value === '' ? undefined : Number(value.replace(',', '.')),
    );

export const brandMatchRow = z.object({
  slug: z.string().trim().min(1, 'Немає адреси товару (slug)'),
  brand: z.string().trim(),
  name: z.string().trim(),
  // An empty cell: the product has no page on the brand's site.
  url: z.union([z.literal(''), z.url('Сторінка — не адреса')]),
});

export const brandProductRow = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'slug — лише a-z, 0-9 і дефіс'),
  brand: z.string().trim().min(1, 'Немає бренду'),
  name: z.string().trim().min(1, 'Немає назви'),
  volume: positive('Обʼєм — не число'),
  unit: z.enum(['', 'ml', 'g', 'pcs']),
  // Hryvnias in the file, kopiyky after (RULES.md).
  price: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || parseHryvnias(value) !== null,
      'Ціна — не сума в гривнях, як 1245 або 1245,50',
    )
    .transform((value) => (value === '' ? undefined : parseHryvnias(value)!)),
  category: z.string().trim(),
  set: z.enum(['', 'так']),
  url: z.url('Сторінка — не адреса'),
});

// A gallery in photo-white's files: media ids, space-separated.
const mediaIds = z
  .string()
  .trim()
  .transform((value) => (value ? value.split(' ').map(Number) : []))
  .pipe(z.array(z.number().int().positive()));

// A row of photo-white's photos.csv: one photo of a product as it is to be, which the developer may
// mark to skip; `media` is the photo it is made from, `status` why the script will not write it,
// `gallery` the product's gallery `list` saw, which `write` finds again or leaves the product alone.
export const photoWhiteRow = z.object({
  slug: z.string().trim().min(1, 'Немає slug'),
  live: z.enum(['так', 'ні']),
  position: z.coerce.number().int().min(1),
  media: z.coerce.number().int().positive(),
  status: z.string().trim(),
  gallery: mediaIds,
  skip: z.enum(['', 'так']),
});

// A row of photo-white's restore.csv: a product's gallery before a write, and the one it wrote.
export const photoWhiteRestoreRow = z.object({
  slug: z.string().trim().min(1),
  images: mediaIds,
  written: mediaIds,
});

// A row of photo-cutouts' cutouts.csv: one photo, by the file `list` cut (`stem`), with the developer's
// two marks: `threshold`, how light the background is on a photo the script cut badly, and `skip`.
export const photoCutoutRow = z.object({
  slug: z.string().trim().min(1, 'Немає slug'),
  live: z.enum(['так', 'ні']),
  position: z.coerce.number().int().min(1),
  media: z.coerce.number().int().positive(),
  file: z.string().trim().min(1, 'Немає файлу'),
  status: z.string().trim(),
  threshold: z
    .literal('')
    .transform(() => undefined)
    .or(z.coerce.number().int().min(1).max(255)),
  skip: z.enum(['', 'так']),
});

export const priceRow = z.object({
  slug: z.string().trim().min(1, 'Немає адреси товару (slug)'),
  // An empty cell leaves the price as it is.
  price: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || parseHryvnias(value) !== null,
      'Ціна — не сума в гривнях, як 1245 або 1245,50',
    )
    .transform((value) => (value === '' ? null : parseHryvnias(value))),
});

// A Ukrainian number however it is typed — 067 123-45-67, 380671234567, +38 (067)… — kept as
// +380671234567, so it can be dialled from Telegram or the admin with one tap.
export const phone = z
  .string()
  .transform((value) => value.replace(/[\s().-]/g, ''))
  .pipe(z.string().regex(/^(\+?38)?0\d{9}$/, 'phoneInvalid'))
  .transform((value) => `+38${value.slice(-10)}`);

// The store's account for a transfer (ISO 13616): UA, two check digits, the bank's six and the
// account's nineteen, 29 in all, whose number mod 97 is 1. Spaces as a bank prints them are dropped.
export const iban = z
  .string()
  .transform((value) => value.replace(/\s/g, '').toUpperCase())
  .pipe(z.string().regex(/^UA\d{27}$/))
  .refine((value) => {
    const digits = `${value.slice(4)}3010${value.slice(2, 4)}`; // U = 30, A = 10
    return BigInt(digits) % 97n === 1n;
  });

// Whose account it is: a sole proprietor's РНОКПП (10 digits) or a company's ЄДРПОУ (8).
export const taxCode = z.string().regex(/^(\d{8}|\d{10})$/);

// A colour of «Кольори сайту», as the colour picker gives it: `#` and six hex digits in lower case.
export const hexColour = z.string().regex(HEX_COLOUR);

// The store's Instagram in the footer's link: its own https address and nothing else.
export const instagramUrl = z.url({
  protocol: /^https$/,
  hostname: /^(www\.)?instagram\.com$/,
});

// The same in an account's forms: the sign-in dialog's field has +380 before it, so a number may come
// without its 0.
export const accountPhone = z
  .string()
  .transform((value) => value.replace(/[\s().-]/g, ''))
  .transform((value) => (/^\d{9}$/.test(value) ? `0${value}` : value))
  .pipe(phone);

// The care finder's answers in `/care-finder?a=` (the first, if repeated) and in a consultation
// request: Payload's ids of the answers' rows, comma-joined. Anything else is no answers.
export const finderAnswers = z
  .preprocess(
    first,
    z
      .string()
      .max(2000)
      .transform((value) => value.split(','))
      .pipe(
        z
          .array(z.string().regex(/^[a-f0-9]{24}$/))
          .min(1)
          .max(50),
      ),
  )
  .catch([]);

// A shopper's consultation request: the form checks it before sending, the server action again.
// A message is a key of `Consultation.errors` in messages/*.json, translated by the form.
export const consultationRequest = z.object({
  name: z.string().trim().min(1, 'nameRequired').max(100, 'nameLong'),
  phone,
  message: z
    .string()
    .trim()
    .max(1000, 'messageLong')
    .transform((value) => value || undefined)
    .optional(),
  // The hidden fields the shopper does not type: a broken one is dropped, never shown as an error.
  product: z.coerce.number().int().positive().optional().catch(undefined),
  answers: finderAnswers,
  locale: z.enum(routing.locales).catch(routing.defaultLocale),
  token: z.string().max(2048).optional().catch(undefined),
});

// The form's fields by name, Turnstile's own `cf-turnstile-response` among them: the request, or
// the error keys of each field the shopper typed.
export const parseConsultationForm = (form: FormData) => {
  const field = (name: string) => form.get(name) ?? undefined;
  const result = consultationRequest.safeParse({
    name: field('name'),
    phone: field('phone'),
    message: field('message'),
    product: field('product'),
    answers: field('answers'),
    locale: field('locale'),
    token: field('cf-turnstile-response'),
  });
  return result.success
    ? { data: result.data }
    : { errors: z.flattenError(result.error).fieldErrors };
};

// Cloudflare's answer to a Turnstile token.
export const turnstileAnswer = z.object({ success: z.boolean() });

// Telegram's answer to `sendMessage`: `ok`, and why not when it is false.
export const telegramAnswer = z.object({
  ok: z.boolean(),
  description: z.string().optional(),
});

// Payload's `/api/users/me`, asked by the browser: who is signed in to the admin, if anyone.
export const adminSession = z.object({
  user: z.object({ role: z.enum(ROLES) }).nullable(),
});

// A page's address, not a section's (RESERVED_SLUGS).
export const pageSlug = z
  .string()
  .refine((slug) => !(RESERVED_SLUGS as readonly string[]).includes(slug));

// A link the owner types into a page: a path of this store, never another site — `//host` and
// `/\host` are one to a browser.
export const internalPath = z.string().regex(/^\/(?![/\\])[^\s\\]*$/);

// What a shopper searches for, from the header's suggestions or the results page's `?q=` (the first,
// if repeated): cut to a hundred characters; under two it is no query yet.
export const searchQuery = z.preprocess(
  first,
  z
    .string()
    .transform((value) => value.trim().slice(0, 100))
    .pipe(z.string().min(2)),
);
export const searchRequest = z.object({
  query: searchQuery,
  locale: z.enum(routing.locales),
});

// The favorites' and the cart's question: the cards of the products a browser kept.
export const cardsRequest = z.object({
  ids: z.array(z.number().int().positive()).max(FAVORITES_LIMIT),
  locale: z.enum(routing.locales),
});

// One line of a cart: a product and how many of it, as an order sends it.
export const cartLine = z.object({
  id: z.number().int().positive(),
  qty: z.number().int().min(1).max(CART_QUANTITY_MAX),
});
// A line as the browser kept it: more than the most is the most.
export const keptCartLine = cartLine.extend({
  qty: z
    .number()
    .int()
    .min(1)
    .transform((qty) => Math.min(qty, CART_QUANTITY_MAX)),
});

const text = (max: number) =>
  z.string().trim().min(1, 'required').max(max, 'long');
const json = (value: unknown) => {
  try {
    return JSON.parse(String(value));
  } catch {
    return undefined;
  }
};
// An address, as an account and a card's receipt take it.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'long')
  .pipe(z.email('emailInvalid'));

// An NP reference as the API writes it; a hidden field left empty is none.
const npRef = z.preprocess((value) => value || undefined, z.guid().optional());

// An order's return token, in the thank-you page's address: 16 random bytes in base64url
// (`returnTokenFor`).
export const returnToken = z.preprocess(first, z.string().regex(/^[\w-]{22}$/));

// A shopper's order: the checkout form checks it before sending, `placeOrder` again. A message is a
// key of `Checkout.errors` in messages/*.json, translated by the form. Nothing here is a price: the
// server reads them (RULES.md); `total` is only the sum the shopper was shown, to be compared.
export const orderRequest = z
  .object({
    firstName: text(50),
    lastName: text(50),
    phone,
    // The settlement and the NP warehouse: chosen from Nova Poshta's search, with their refs, or
    // typed by hand while the search does not work.
    settlement: text(200),
    warehouse: text(200),
    payment: z.enum(CHECKOUT_PAYMENTS, 'paymentRequired'),
    comment: z
      .string()
      .trim()
      .max(500, 'long')
      .transform((value) => value || undefined)
      .optional(),
    // The hidden fields the shopper does not type: a broken one fails the order, never a field.
    returnToken,
    lines: z.preprocess(
      json,
      z
        .array(cartLine)
        .min(1)
        .max(CART_LINES)
        .refine(
          (lines) => new Set(lines.map(({ id }) => id)).size === lines.length,
        ),
    ),
    total: z.coerce.number().pipe(kopiyky),
    settlementRef: npRef,
    warehouseRef: npRef,
    locale: z.enum(routing.locales).catch(routing.defaultLocale),
    token: z.string().max(2048).optional().catch(undefined),
    // Where monobank sends a card's fiscal receipt: asked, and required, only for a card. It goes to
    // mono and is not kept with the order.
    email: z.preprocess((value) => value || undefined, email.optional()),
  })
  .refine((order) => order.payment !== 'card' || order.email, {
    path: ['email'],
    message: 'required',
    // Told with the other fields' errors, not after they are fixed.
    when: ({ value }) => typeof value === 'object' && value !== null,
  });

// The checkout form's fields by name, Turnstile's `cf-turnstile-response` among them: the order, or
// the error keys of each field the shopper typed — none when only a hidden field is broken.
export const parseOrderForm = (form: FormData) => {
  const field = (name: string) => form.get(name) ?? undefined;
  const result = orderRequest.safeParse({
    firstName: field('firstName'),
    lastName: field('lastName'),
    phone: field('phone'),
    settlement: field('settlement'),
    warehouse: field('warehouse'),
    payment: field('payment'),
    comment: field('comment'),
    returnToken: field('returnToken'),
    lines: field('lines'),
    total: field('total'),
    settlementRef: field('settlementRef'),
    warehouseRef: field('warehouseRef'),
    locale: field('locale'),
    token: field('cf-turnstile-response'),
    email: field('email'),
  });
  if (result.success) return { data: result.data };
  const {
    firstName,
    lastName,
    phone,
    settlement,
    warehouse,
    payment,
    comment,
    email,
  } = z.flattenError(result.error).fieldErrors;
  const errors = {
    firstName,
    lastName,
    phone,
    settlement,
    warehouse,
    payment,
    comment,
    email,
  };
  return {
    errors: Object.fromEntries(
      Object.entries(errors).filter(([, keys]) => keys),
    ) as Partial<typeof errors>,
  };
};

// What a shopper types to find their settlement, and then their NP warehouse in it — an empty
// query lists the first warehouses.
export const settlementQuery = z.string().trim().min(2).max(50);
export const warehouseQuery = z.object({
  ref: z.guid(),
  query: z.string().trim().max(50),
});

// Nova Poshta's answer to any method: HTTP 200 even when it failed; `success` says which. `info`
// is left out: an array in one answer, an object in another.
export const npAnswer = z.object({
  success: z.boolean(),
  data: z.array(z.unknown()),
  errors: z.array(z.string()).catch([]),
  errorCodes: z.array(z.string()).catch([]),
});
// `searchSettlements`: one result, whose `Addresses` are the matches; `Warehouses` is how many
// NP warehouses the settlement has.
export const npSettlements = z
  .array(
    z.object({
      Addresses: z.array(
        z.object({
          Ref: z.guid(),
          Present: z.string(),
          Warehouses: z.coerce.number(),
        }),
      ),
    }),
  )
  .max(1);
// `getWarehouses`: an NP warehouse — a branch or a parcel locker — and whether a parcel can be
// sent to it: `DenyToSelect` is "1" when not.
export const npWarehouses = z.array(
  z.object({
    Ref: z.guid(),
    Description: z.string(),
    WarehouseStatus: z.string(),
    DenyToSelect: z.coerce.string(),
  }),
);
// What a waybill is made of: the key's own counterparty and its contact with a phone, the city a
// settlement's NP warehouses are in, the recipient and their contact as `save` returns them.
export const npCounterparties = z.array(z.object({ Ref: z.guid() })).min(1);
export const npContacts = z
  .array(z.object({ Ref: z.guid(), Phones: z.string() }))
  .min(1);
export const npCities = z.array(z.object({ CityRef: z.guid() })).min(1);
export const npRecipients = z
  .array(
    z.object({
      Ref: z.guid(),
      ContactPerson: z.object({
        data: z.array(z.object({ Ref: z.guid() })).min(1),
      }),
    }),
  )
  .min(1);
// The waybill `save` made.
export const npDocuments = z
  .array(z.object({ IntDocNumber: z.string().regex(/^\d{14}$/) }))
  .min(1);
// `getStatusDocuments`: one per number asked.
export const npTracking = z.array(
  z.object({
    Number: z.string(),
    StatusCode: z.coerce.string(),
    Status: z.string(),
  }),
);

// The waybill form: the order and its box, in kilograms and centimetres. `again` is the manager's own
// word that a request Nova Poshta never answered left no waybill.
export const waybillRequest = z.object({
  id: z.coerce.number().int().positive(),
  weight: z.coerce.number().min(0.1).max(30),
  width: z.coerce.number().min(1).max(120),
  length: z.coerce.number().min(1).max(120),
  height: z.coerce.number().min(1).max(120),
  again: z.boolean().optional(),
});

// An order's printable document: its address `/api/orders/<id>/document/<kind>`.
export const orderDocumentRequest = z.object({
  id: z.coerce.number().int().positive(),
  kind: z.enum(['packing-slip', 'sales-invoice']),
});

// monobank acquiring's answers: `invoice/create` gives the invoice and the page the shopper pays
// on, `pubkey` the base64 of a PEM key that signs webhooks.
export const monoInvoice = z.object({
  invoiceId: z.string().min(1).max(100),
  // Kept with the order and shown as a link: a web address alone.
  pageUrl: z.url({ protocol: /^https?$/ }),
});
export const monoPubkey = z.object({ key: z.string().min(1) });
// What mono says when it refuses a request.
export const monoError = z.object({
  errCode: z.string().optional(),
  errText: z.string().optional(),
});
// A webhook's body, once its signature holds, and mono's answer on an invoice, the same body: only
// what moves an order. The status stays a string — one mono adds later moves nothing
// (`monoPayment`), and a 400 would only make mono send it again.
export const monoEvent = z.object({
  invoiceId: z.string().min(1).max(100),
  status: z.string().max(50),
});

// Payload refuses a blank password when it signs in, so one is never set.
const newPassword = z
  .string()
  .max(200, 'long')
  .refine((value) => value.trim().length >= 8, 'passwordShort');
const turnstileToken = z.string().max(2048).optional().catch(undefined);

// A shopper's account: each form checks its schema before sending, its server action again. A
// message is a key of `Account.errors` in messages/*.json, translated by the form.
export const signInRequest = z.object({
  email,
  // Whatever a password was when it was set: only the length a hash is worth computing for.
  password: z
    .string()
    .max(200, 'long')
    .refine((value) => value.trim(), 'required'),
  // From a letter's link (`/account/verify`).
  token: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .optional()
    .catch(undefined),
});
// `token` stays a letter's here, so Turnstile's keeps its own name.
export const phoneSignInRequest = signInRequest
  .omit({ email: true })
  .extend({ phone: accountPhone, 'cf-turnstile-response': turnstileToken });
export const registerRequest = z.object({
  firstName: text(50),
  lastName: text(50),
  phone: accountPhone,
  email,
  password: newPassword,
  locale: z.enum(routing.locales).catch(routing.defaultLocale),
  token: turnstileToken,
});
// «Надіслати лист ще раз» and «Забули пароль?».
export const emailRequest = z.object({ email, token: turnstileToken });
// What Payload puts in a letter's link: 20 random bytes in hex.
export const accountToken = z.preprocess(
  first,
  z.string().regex(/^[a-f0-9]{40}$/),
);
// What the checkout sends to pay for an order it just placed: its secret and the receipt's address.
export const cardPayment = z.object({ token: returnToken, email });
export const passwordReset = z.object({
  token: accountToken,
  password: newPassword,
});
export const profileUpdate = z.object({
  firstName: text(50),
  lastName: text(50),
  // Optional, and clearing it clears it.
  phone: z.preprocess((value) => value || null, accountPhone.nullable()),
  token: turnstileToken,
});

// What Google says of a person, in the `id_token` of its token endpoint's answer.
export const googleAnswer = z.object({ id_token: z.string() });
export const googleIdentity = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(),
  exp: z.number(),
  sub: z.string().min(1),
  email,
  email_verified: z.literal(true),
  hd: z.string().optional(),
  given_name: z.string().optional(),
  family_name: z.string().optional(),
});
// What the browser keeps while it is at Google.
export const googleTrip = z.object({
  state: z.string().min(1),
  verifier: z.string().min(1),
  from: z.string(),
});
// Why Google's way in ended on `/account`.
export const googleRefusal = z
  .preprocess(first, z.enum(['failed', 'usePassword', 'unavailable']))
  .optional()
  .catch(undefined);

// A form's fields by name, Turnstile's own `cf-turnstile-response` as `token`: the data, or the error
// keys of each field the shopper typed.
export const parseAccountForm = <Schema extends z.ZodObject>(
  schema: Schema,
  form: FormData,
) => {
  const result = schema.safeParse({
    token: form.get('cf-turnstile-response') ?? undefined,
    ...Object.fromEntries(form),
  });
  return result.success
    ? { data: result.data }
    : {
        errors: z.flattenError(result.error).fieldErrors as Partial<
          Record<AccountField, string[]>
        >,
      };
};

// The admin asks for a photo's key in Blob (src/lib/upload-names.ts); the rest is Payload's to check.
export const uploadKeyRequest = z.object({ filename: z.string().min(1) });

// A marked photo's address (src/lib/watermark.ts), asked by anyone: a media id the database can hold
// (Postgres `integer`) and a file name. Anything else is no photo.
export const markedPhotoParams = z.object({
  id: z.coerce.number().int().positive().max(2_147_483_647),
  filename: z.string().min(1),
});
