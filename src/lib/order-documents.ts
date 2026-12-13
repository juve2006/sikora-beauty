import { formatDateTime, formatHryvnias, offerPrice } from './utils';
import { wordmark } from './wordmark';
import type { Order, PaymentDetail } from '@/payload-types';

// The store's own documents for an order, printed by the manager from its page in the admin (task
// order-delivery-note): the packing slip that goes in the parcel and the sales invoice, «видаткова
// накладна», in two copies. Not Nova Poshta's waybill. Pure: the endpoint on `orders` reads the order
// and the payment details and answers what these return.

// HTML whose every value is escaped unless it is HTML itself: a name or an address the shopper typed
// never becomes markup. The tag is not called `html`, which prettier would reformat as HTML.
export class Html {
  constructor(readonly value: string) {}
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const piece = (value: unknown): string =>
  value instanceof Html
    ? value.value
    : Array.isArray(value)
      ? value.map(piece).join('')
      : value === null || value === undefined || value === false
        ? ''
        : escape(String(value));

export const markup = (strings: TemplateStringsArray, ...values: unknown[]) =>
  new Html(
    strings.reduce(
      (out, string, index) =>
        out + string + (index < values.length ? piece(values[index]) : ''),
      '',
    ),
  );

// Ukrainian words for a sum, as a sales invoice writes it: «Одна тисяча чотириста дев'яносто гривень 00
// копійок». Гривня and тисяча are feminine, мільйон masculine.
const ones = {
  masculine: ['', 'один', 'два'],
  feminine: ['', 'одна', 'дві'],
  rest: [
    '',
    '',
    '',
    'три',
    'чотири',
    "п'ять",
    'шість',
    'сім',
    'вісім',
    "дев'ять",
  ],
};
const teens = [
  'десять',
  'одинадцять',
  'дванадцять',
  'тринадцять',
  'чотирнадцять',
  "п'ятнадцять",
  'шістнадцять',
  'сімнадцять',
  'вісімнадцять',
  "дев'ятнадцять",
];
const tens = [
  '',
  '',
  'двадцять',
  'тридцять',
  'сорок',
  "п'ятдесят",
  'шістдесят',
  'сімдесят',
  'вісімдесят',
  "дев'яносто",
];
const hundreds = [
  '',
  'сто',
  'двісті',
  'триста',
  'чотириста',
  "п'ятсот",
  'шістсот',
  'сімсот',
  'вісімсот',
  "дев'ятсот",
];

// The form a number takes the noun in: 1 гривня, 2 гривні, 5 гривень, 11 гривень.
const form = (n: number, [one, few, many]: readonly string[]) => {
  const last = n % 100;
  if (last >= 11 && last <= 14) return many;
  const unit = n % 10;
  return unit === 1 ? one : unit >= 2 && unit <= 4 ? few : many;
};

const upTo999 = (n: number, feminine: boolean) => {
  const unit = n % 10;
  const ten = Math.trunc(n / 10) % 10;
  const words = [hundreds[Math.trunc(n / 100)]];
  if (ten === 1) words.push(teens[unit]);
  else
    words.push(
      tens[ten],
      unit < 3
        ? ones[feminine ? 'feminine' : 'masculine'][unit]
        : ones.rest[unit],
    );
  return words.filter(Boolean).join(' ');
};

export function hryvniasInWords(kopiyky: number) {
  const hryvnias = Math.trunc(kopiyky / 100);
  const rest = kopiyky % 100;
  const words: string[] = [];
  for (const [n, feminine, forms] of [
    [
      Math.trunc(hryvnias / 1_000_000),
      false,
      ['мільйон', 'мільйони', 'мільйонів'],
    ],
    [Math.trunc(hryvnias / 1000) % 1000, true, ['тисяча', 'тисячі', 'тисяч']],
  ] as const)
    if (n) words.push(upTo999(n, feminine), form(n, forms));
  if (hryvnias % 1000) words.push(upTo999(hryvnias % 1000, true));
  if (!hryvnias) words.push('нуль');
  words.push(form(hryvnias, ['гривня', 'гривні', 'гривень']));
  const text = words.join(' ');
  return `${text[0].toUpperCase()}${text.slice(1)} ${String(rest).padStart(2, '0')} ${form(rest, ['копійка', 'копійки', 'копійок'])}`;
}

// A sales invoice's sums, always with kopiyky: 149000 → «1490,00».
const amount = (kopiyky: number) => offerPrice(kopiyky).replace('.', ',');

// The supplier's code is named by its length: a ФОП's РНОКПП has 10 digits, a company's ЄДРПОУ 8.
const codeName = (code?: string | null) =>
  code?.length === 8 ? 'ЄДРПОУ' : 'РНОКПП';

// The day at Kyiv's time, «13.12.2026».
export const day = (date: string | Date) =>
  formatDateTime(new Date(date).toISOString()).slice(0, 10);

// Surname first, as a Ukrainian document names a person.
const shopperName = (order: Order) => `${order.lastName} ${order.firstName}`;

const product = (line: Order['lines'][number]) =>
  [line.name, line.brand, line.volume].filter(Boolean).join(', ');

const logo = markup`<svg class="logo" viewBox="0 0 ${wordmark.width} ${wordmark.height.name}" role="img" aria-label="ROSYNA SKIN"><path d="${wordmark.line}" fill="currentColor"/></svg>`;

const style = new Html(`
  @page { size: A4; margin: 15mm; }
  * { box-sizing: border-box; }
  body { font: 11pt/1.4 system-ui, sans-serif; color: #000; margin: 0; padding: 15mm; }
  .toolbar { display: flex; gap: 12px; align-items: center; margin-bottom: 24px; font-size: 10pt; }
  .toolbar button { font: inherit; padding: 6px 16px; cursor: pointer; }
  .toolbar input { font: inherit; width: 8em; }
  .logo { height: 28px; display: block; margin-bottom: 16px; }
  h1 { font-size: 15pt; margin: 0 0 12px; }
  p { margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0 8px; }
  th, td { border: 1px solid #000; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { font-weight: 600; }
  .number { text-align: right; white-space: nowrap; }
  .total { font-weight: 600; text-align: right; }
  .signatures { display: flex; gap: 48px; margin-top: 32px; }
  .signatures p { flex: 1; }
  .copy + .copy { break-before: page; }
  /* Last, so that it wins over the screen's rules above. */
  @media print { body { padding: 0; } .toolbar { display: none; } }
`);

const page = (title: string, body: Html, script?: Html) =>
  markup`<!doctype html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>${title}</title>
<style>${style}</style>
</head>
<body>
${body}
${script ? markup`<script>${script}</script>` : ''}
</body>
</html>`.value;

const printButton = markup`<button type="button" onclick="window.print()">Друкувати</button>`;

// What the parcel carries: who it is for, what is in it and how it was paid; nothing of the store's
// accounts, the manager's note or the order's statuses.
export function packingSlip(order: Order, paymentLabel: string) {
  const title = `Пакувальний лист до замовлення № ${order.id}`;
  return page(
    title,
    markup`<div class="toolbar">${printButton}</div>
${logo}
<h1>Пакувальний лист</h1>
<p>Замовлення № ${order.id} від ${day(order.createdAt)}</p>
<p>Одержувач: ${shopperName(order)}, ${order.phone}</p>
<p>Доставка: Нова Пошта, ${order.settlement}, ${order.warehouse}</p>
<table>
<thead><tr><th>№</th><th>Товар</th><th class="number">Кількість</th><th class="number">Ціна, грн</th><th class="number">Сума, грн</th></tr></thead>
<tbody>${order.lines.map(
      (line, index) =>
        markup`<tr><td>${index + 1}</td><td>${product(line)}</td><td class="number">${line.quantity}</td><td class="number">${formatHryvnias(line.price)}</td><td class="number">${formatHryvnias(line.price * line.quantity)}</td></tr>`,
    )}</tbody>
</table>
<p class="total">Разом: ${formatHryvnias(order.total)} грн</p>
<p>Оплата: ${paymentLabel}</p>`,
  );
}

// «Видаткова накладна»: the ФОП as supplier, numbered by the order and dated the day it is printed,
// which the manager may change on the page; no VAT, as the ФОП pays none (the developer, 2026-12-13).
// Two copies, one for the parcel and one the store keeps, on a page each.
export function salesInvoice(
  order: Order,
  details: Pick<PaymentDetail, 'recipient' | 'code' | 'iban'>,
  today: string,
) {
  const title = `Видаткова накладна № ${order.id}`;
  const copy = markup`<section class="copy">
<h1>Видаткова накладна № ${order.id} від <span class="date">${today}</span></h1>
<p>Постачальник: ${details.recipient}, ${codeName(details.code)} ${details.code}${details.iban ? markup`, IBAN ${details.iban}` : ''}</p>
<p>Покупець: ${shopperName(order)}, тел. ${order.phone}</p>
<p>Підстава: замовлення № ${order.id} від ${day(order.createdAt)}</p>
<table>
<thead><tr><th>№</th><th>Товар</th><th>Од.</th><th class="number">Кількість</th><th class="number">Ціна, грн</th><th class="number">Сума, грн</th></tr></thead>
<tbody>${order.lines.map(
    (line, index) =>
      markup`<tr><td>${index + 1}</td><td>${product(line)}</td><td>шт.</td><td class="number">${line.quantity}</td><td class="number">${amount(line.price)}</td><td class="number">${amount(line.price * line.quantity)}</td></tr>`,
  )}</tbody>
</table>
<p class="total">Разом: ${amount(order.total)} грн</p>
<p class="total">Без ПДВ</p>
<p>Всього на суму: ${hryvniasInWords(order.total)}</p>
<div class="signatures"><p>Відпустив: ____________________</p><p>Отримав: ____________________</p></div>
</section>`;
  return page(
    title,
    markup`<div class="toolbar"><label>Дата накладної <input id="date" value="${today}"></label>${printButton}</div>
${copy}
${copy}`,
    new Html(
      "document.getElementById('date').addEventListener('input', (event) => { for (const date of document.querySelectorAll('.date')) date.textContent = event.target.value; });",
    ),
  );
}

// A page that says why there is no document: no role, no such order, no payment details.
export const notice = (text: string) => page(text, markup`<p>${text}</p>`);
