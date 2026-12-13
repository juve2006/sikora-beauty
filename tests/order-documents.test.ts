import { beforeEach, describe, expect, it, vi } from 'vitest';

import { orderDocument } from '@/collections/orders';
import {
  day,
  markup,
  hryvniasInWords,
  packingSlip,
  salesInvoice,
} from '@/lib/order-documents';
import type { Order } from '@/payload-types';

// The store's own documents of an order (task order-delivery-note): the packing slip and the sales
// invoice, and who may open them.

const order = {
  id: 123,
  createdAt: '2026-12-12T21:30:00.000Z',
  updatedAt: '2026-12-12T21:30:00.000Z',
  firstName: 'Олена',
  lastName: 'Петренко <b>',
  phone: '+380501234567',
  settlement: 'Київ',
  warehouse: 'Відділення №5',
  payment: 'transfer',
  total: 149000,
  status: 'confirmed',
  paymentStatus: 'paid',
  managerNote: 'дзвонити після 18:00',
  monoInvoiceId: 'inv-secret',
  lines: [
    {
      name: 'Hydro Marin Cream',
      brand: 'Dr.Spiller',
      volume: '50 мл',
      price: 120000,
      quantity: 1,
    },
    { name: 'Тонік', brand: null, volume: null, price: 14500, quantity: 2 },
  ],
} as unknown as Order;

const details = {
  recipient: 'ФОП Сікора Євген',
  code: '1234567890',
  iban: 'UA213223130000026007233566001',
};

describe('hryvniasInWords', () => {
  it.each([
    [0, 'Нуль гривень 00 копійок'],
    [100, 'Одна гривня 00 копійок'],
    [201, 'Дві гривні 01 копійка'],
    [502, "П'ять гривень 02 копійки"],
    [1111, 'Одинадцять гривень 11 копійок'],
    [2100, 'Двадцять одна гривня 00 копійок'],
    [2250, 'Двадцять дві гривні 50 копійок'],
    [149000, "Одна тисяча чотириста дев'яносто гривень 00 копійок"],
    [100000, 'Одна тисяча гривень 00 копійок'],
    [200000, 'Дві тисячі гривень 00 копійок'],
    [1500000, "П'ятнадцять тисяч гривень 00 копійок"],
    [100100000, 'Один мільйон одна тисяча гривень 00 копійок'],
    [
      234567899,
      "Два мільйони триста сорок п'ять тисяч шістсот сімдесят вісім гривень 99 копійок",
    ],
  ])('%i → %s', (kopiyky, words) => {
    expect(hryvniasInWords(kopiyky)).toBe(words);
  });
});

describe('markup', () => {
  it('escapes every value but HTML itself', () => {
    const inner = markup`<i>${1}</i>`;
    expect(markup`<p>${'<script>"&\''}</p>${inner}`.value).toBe(
      '<p>&#60;script&#62;&#34;&#38;&#39;</p><i>1</i>',
    );
  });
});

describe('packingSlip', () => {
  const page = packingSlip(order, 'Переказ на рахунок');

  it('names the order, the shopper, the address, the lines and the payment', () => {
    for (const text of [
      'Замовлення № 123 від 12.12.2026',
      'Петренко &#60;b&#62; Олена, +380501234567',
      'Нова Пошта, Київ, Відділення №5',
      'Hydro Marin Cream, Dr.Spiller, 50 мл',
      '<td class="number">2</td><td class="number">145</td><td class="number">290</td>',
      'Разом: 1490 грн',
      'Оплата: Переказ на рахунок',
    ])
      expect(page).toContain(text);
    expect(page).not.toContain('<b>');
  });

  it('carries nothing of the store’s accounts, the note, the mono invoice or the VAT line', () => {
    for (const text of ['1234567890', 'UA21', 'дзвонити', 'inv-secret', 'ПДВ'])
      expect(page).not.toContain(text);
  });
});

describe('salesInvoice', () => {
  const page = salesInvoice(order, details, '13.12.2026');

  it('is numbered by the order, dated the day given, from the ФОП, without VAT, in words', () => {
    for (const text of [
      'Видаткова накладна № 123 від <span class="date">13.12.2026</span>',
      'Постачальник: ФОП Сікора Євген, РНОКПП 1234567890, IBAN UA213223130000026007233566001',
      'Покупець: Петренко &#60;b&#62; Олена, тел. +380501234567',
      'Підстава: замовлення № 123 від 12.12.2026',
      '<td>шт.</td><td class="number">2</td><td class="number">145,00</td><td class="number">290,00</td>',
      'Разом: 1490,00 грн',
      'Без ПДВ',
      // The apostrophe is escaped, as every value is; a browser shows it as is.
      'Всього на суму: Одна тисяча чотириста дев&#39;яносто гривень 00 копійок',
      'Відпустив:',
      'Отримав:',
    ])
      expect(page).toContain(text);
    expect(page).not.toContain('дзвонити');
  });

  it('prints two copies', () => {
    expect(page.match(/<section class="copy">/g)).toHaveLength(2);
  });

  it('leaves the IBAN out when the details have none', () => {
    expect(
      salesInvoice(order, { ...details, iban: null }, '13.12.2026'),
    ).toContain('РНОКПП 1234567890</p>');
  });

  it('names a company’s 8-digit code ЄДРПОУ', () => {
    expect(
      salesInvoice(order, { ...details, code: '12345678' }, '13.12.2026'),
    ).toContain('Постачальник: ФОП Сікора Євген, ЄДРПОУ 12345678,');
  });
});

describe('day', () => {
  it('is the day at Kyiv’s time', () => {
    expect(day('2026-12-12T22:30:00.000Z')).toBe('13.12.2026');
  });
});

describe('GET /api/orders/:id/document/:kind', () => {
  const payload = { findByID: vi.fn(), findGlobal: vi.fn() };
  const owner = { collection: 'users', role: 'owner', id: 1 };
  const open = (
    routeParams: object = { id: '123', kind: 'packing-slip' },
    user: unknown = owner,
  ) =>
    orderDocument.handler({
      user,
      payload,
      routeParams,
    } as never) as Promise<Response>;

  beforeEach(() => {
    vi.resetAllMocks();
    payload.findByID.mockResolvedValue(order);
    payload.findGlobal.mockResolvedValue(details);
  });

  it.each([
    ['a shopper', { collection: 'customers', id: 1 }],
    ['a visitor', null],
  ])('%s: 403, reading nothing', async (_, user) => {
    const response = await open(undefined, user);

    expect(response.status).toBe(403);
    expect(payload.findByID).not.toHaveBeenCalled();
    expect(payload.findGlobal).not.toHaveBeenCalled();
  });

  it('reads the order with the role’s access and answers the page, never cached', async () => {
    const response = await open();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/html');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).toContain('Пакувальний лист');
    expect(payload.findByID).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'orders',
        id: 123,
        overrideAccess: false,
        user: owner,
      }),
    );
  });

  it.each([
    ['an unknown kind', { id: '123', kind: 'waybill' }],
    ['a bad id', { id: '1; drop', kind: 'packing-slip' }],
  ])('%s: 404, reading nothing', async (_, params) => {
    expect((await open(params)).status).toBe(404);
    expect(payload.findByID).not.toHaveBeenCalled();
  });

  it('an order it cannot read: 404', async () => {
    payload.findByID.mockResolvedValue(null);

    expect((await open()).status).toBe(404);
  });

  it('the sales invoice takes the payment details', async () => {
    const response = await open({ id: '123', kind: 'sales-invoice' });

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('ФОП Сікора Євген');
  });

  it.each([
    ['the recipient', { recipient: null }],
    ['the code', { code: null }],
  ])(
    'no sales invoice without %s: 409 saying what to fill in',
    async (_, missing) => {
      payload.findGlobal.mockResolvedValue({ ...details, ...missing });

      const response = await open({ id: '123', kind: 'sales-invoice' });

      expect(response.status).toBe(409);
      expect(await response.text()).toContain('Реквізити для оплати');
    },
  );
});
