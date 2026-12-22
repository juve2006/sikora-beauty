import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

import en from '../../messages/en.json' with { type: 'json' };
import uk from '../../messages/uk.json' with { type: 'json' };

// The checkout end to end (task `cart-and-checkout`): a production build, the products
// tests/e2e/seed.ts made and the Nova Poshta stub, in each language. The order is checked where
// the manager reads it: in the database.

const database = new pg.Pool({ connectionString: process.env.DATABASE_URL });
test.afterAll(() => database.end());

const product = 'Сироватка E2E';

const order = async (id: number) => {
  const { rows } = await database.query(
    'select total, settlement, settlement_ref, warehouse_ref, payment, payment_status, locale from orders where id = $1',
    [id],
  );
  const lines = await database.query(
    'select product_id, price, quantity from orders_lines where _parent_id = $1',
    [id],
  );
  return { ...rows[0], lines: lines.rows };
};

// The serum's category, where its card is.
const serumCatalog = async () => {
  const { rows } = await database.query(
    `select c.slug from categories c
       join products_rels r on r.categories_id = c.id
       join products p on p.id = r.parent_id
     where p.slug = 'e2e-serum'`,
  );
  return `/catalog/${rows[0].slug}`;
};

// The cart with one serum in it — from its category, to its page, into the cart — then the cart.
const addSerum = async (page: Page, prefix: string, m: typeof uk) => {
  await page.goto(`${prefix}${await serumCatalog()}`);
  await page.getByRole('link', { name: product }).first().click();
  await expect(page).toHaveURL(/\/product\/e2e-serum$/);
  await page
    .getByRole('button', { name: m.Product.addToCart, exact: true })
    .click();
  // The header's cart, named with its count: «Кошик, 1 товар», «Cart, 1 item».
  await expect(
    page.getByRole('link', { name: new RegExp(`^${m.Cart.title}, 1 `) }),
  ).toBeVisible();
  await page.getByRole('link', { name: m.Product.goToCart }).click();
  await expect(page).toHaveURL(/\/cart$/);
};

const fillContacts = async (
  page: Page,
  m: typeof uk,
  payment: 'link' | 'transfer' | 'card' = 'link',
) => {
  await page.getByLabel(m.Checkout.firstName).fill('Олена');
  await page.getByLabel(m.Checkout.lastName).fill('Тестова');
  await page.getByLabel(m.Checkout.phone).fill('067 123 45 67');
  await page.getByRole('radio', { name: m.Checkout[payment] }).check();
};

// The cart as this browser keeps it (src/lib/cart.ts), not the header's link: the footer has one named
// «Кошик» whatever the cart holds.
const cartInBrowser = (page: Page) =>
  page.evaluate(() => localStorage.getItem('cart'));

// The order the thanks page names, once it is placed: the address carries its secret, and the
// page's heading its number.
const placed = async (page: Page, m: typeof uk) => {
  await page.getByRole('button', { name: m.Checkout.submit }).click();
  return thanked(page);
};

const thanked = async (page: Page) => {
  await expect(page).toHaveURL(/\/cart\/thanks\?t=[\w-]{22}$/);
  const { rows } = await database.query(
    'select id from orders where return_token = $1',
    [new URL(page.url()).searchParams.get('t')],
  );
  const id = Number(rows[0].id);
  await expect(page.locator('h1')).toContainText(String(id));
  return id;
};

for (const [locale, m, prefix] of [
  ['uk', uk, ''],
  ['en', en, '/en'],
] as const) {
  test(`orders two from the cart, the branch from the search (${locale})`, async ({
    page,
  }) => {
    await addSerum(page, prefix, m);
    // The serum is on discount (seed.ts): the cart crosses out its regular price.
    // `<s>` has no role of its own: Playwright gives `deletion` to `<del>` alone.
    await expect(
      page.locator('s', { hasText: m.Product.regularPrice }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: m.Cart.more.replace('{name}', product) })
      .click();
    await expect(
      page.getByText(m.Cart.quantity.replace('{qty}', '2')),
    ).toBeAttached();

    await page.getByLabel(m.Checkout.settlement).fill('Бров');
    await page.getByRole('button', { name: /Бровари/ }).click();
    await page.getByRole('button', { name: /Відділення №1/ }).click();
    await fillContacts(page, m);
    const id = await placed(page, m);

    // The ordered lines left the cart.
    await expect.poll(() => cartInBrowser(page)).toBe('[]');
    // The order charges the discount, and its line keeps it.
    const { rows } = await database.query(
      "select id, sale_price from products where slug = 'e2e-serum'",
    );
    const price = Number(rows[0].sale_price);
    expect(await order(id)).toMatchObject({
      total: String(2 * price),
      settlement: 'м. Бровари, Броварський р-н, Київська обл.',
      settlement_ref: 'e715719e-4b33-11e4-ab6d-005056801329',
      warehouse_ref: '5a39e5b2-e1c2-11e3-8c4a-0050568002cf',
      payment: 'link',
      locale,
      lines: [{ product_id: rows[0].id, price: String(price), quantity: '2' }],
    });
  });
}

// A transfer (task `transfer-payment`): offered for an order wholly in stock, and the thanks page
// gives the store's account, each detail copied for the shopper's banking app.
for (const [locale, m, prefix] of [
  ['uk', uk, ''],
  ['en', en, '/en'],
] as const) {
  test(`pays by a transfer to the store's account (${locale})`, async ({
    page,
    context,
  }) => {
    await addSerum(page, prefix, m);
    await page.getByLabel(m.Checkout.settlement).fill('Бров');
    await page.getByRole('button', { name: /Бровари/ }).click();
    await page.getByRole('button', { name: /Відділення №1/ }).click();
    await fillContacts(page, m, 'transfer');
    const id = await placed(page, m);

    expect(await order(id)).toMatchObject({
      payment: 'transfer',
      payment_status: 'awaiting',
    });
    const details = page.getByRole('region', {
      name: m.Checkout.transferTitle,
    });
    await expect(details).toContainText('ФОП Тестова Олена Петрівна');
    await expect(details).toContainText('UA21 3223 1300 0002 6007 2335 6600 1');
    await expect(details).toContainText('1234567890');
    await expect(details).toContainText(`Оплата замовлення №${id}`);
    await expect(page.getByText(m.Checkout.placedText)).toHaveCount(0);
    // Nothing wider than the screen: the IBAN wraps on a phone.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()!.width);

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const copy = details.getByRole('button', {
      name: new RegExp(`: ${m.Checkout.iban}$`),
    });
    await copy.click();
    await expect(copy).toContainText(m.Checkout.copied);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'UA213223130000026007233566001',
    );
  });
}

// A card (task `mono-payment`): the order is placed, monobank's page — tests/e2e/mono-stub.mjs —
// takes the sum the database has, and the thanks say what mono's signed webhook told the order.
const monoStub = (path: string) => fetch(`http://127.0.0.1:4012/${path}`);
const invoiceOf = async (id: number) => {
  const { rows } = await database.query(
    'select mono_invoice_id, payment_status from orders where id = $1',
    [id],
  );
  return rows[0];
};
const fillCardOrder = async (
  page: Page,
  email = 'olena@example.com',
  m: typeof uk = uk,
  prefix = '',
) => {
  await addSerum(page, prefix, m);
  await page.getByLabel(m.Checkout.settlement).fill('Бров');
  await page.getByRole('button', { name: /Бровари/ }).click();
  await page.getByRole('button', { name: /Відділення №1/ }).click();
  await fillContacts(page, m, 'card');
  await page.getByLabel(m.Checkout.email).fill(email);
};
const toMono = async (page: Page, m?: typeof uk, prefix?: string) => {
  await fillCardOrder(page, undefined, m, prefix);
  await page.getByRole('button', { name: (m ?? uk).Checkout.submit }).click();
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:4012\/pay\//);
  const invoice = new URL(page.url()).pathname.split('/')[2];
  const { rows } = await database.query(
    'select total, payment_status from orders where mono_invoice_id = $1',
    [invoice],
  );
  expect(rows[0].payment_status).toBe('awaiting');
  await expect(page.locator('p')).toHaveText(String(rows[0].total));
  return invoice;
};

test('pays by card on monobank’s page', async ({ page }) => {
  await toMono(page);
  await page.getByRole('link', { name: 'Оплатити' }).click();
  const id = await thanked(page);

  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardPaid);
  expect(await order(id)).toMatchObject({
    payment: 'card',
    payment_status: 'paid',
  });
  // The ordered lines left the cart as the page went to mono.
  await expect.poll(() => cartInBrowser(page)).toBe('[]');
});

// Task `card-return`: the shopper leaves mono's page without paying.
for (const [locale, m, prefix] of [
  ['uk', uk, ''],
  ['en', en, '/en'],
] as const) {
  test(`Back from monobank’s page leads to the order, paid on the same invoice (${locale})`, async ({
    page,
  }) => {
    const invoice = await toMono(page, m, prefix);
    await page.goBack();
    const id = await thanked(page);
    expect(new URL(page.url()).pathname).toBe(`${prefix}/cart/thanks`);
    await expect(page.getByRole('status')).toHaveText(m.Checkout.cardOpen);
    await expect.poll(() => cartInBrowser(page)).toBe('[]');

    await page.getByRole('link', { name: m.Checkout.cardContinue }).click();
    await expect(page).toHaveURL(`http://127.0.0.1:4012/pay/${invoice}`);
    await page.getByRole('link', { name: 'Оплатити' }).click();
    expect(await thanked(page)).toBe(id);
    await expect(page.getByRole('status')).toHaveText(m.Checkout.cardPaid);
    await expect(
      page.getByRole('link', { name: m.Checkout.cardContinue }),
    ).toHaveCount(0);
    expect(await invoiceOf(id)).toEqual({
      mono_invoice_id: invoice,
      payment_status: 'paid',
    });
  });
}

// A browser that keeps the page left in its memory shows it again on «Back». This one never does, so
// the way to mono is called off, which leaves the page where it was, and the page is told it is back.
test('a page brought back from the browser’s memory is read again', async ({
  page,
}) => {
  const back = () =>
    page.evaluate(() =>
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      ),
    );
  await page.route('http://127.0.0.1:4012/pay/**', (route) =>
    route.abort('aborted'),
  );
  await fillCardOrder(page);
  await page.getByRole('button', { name: uk.Checkout.submit }).click();
  await expect(page).toHaveURL(/\/cart\/thanks\?t=/);
  await back();
  const id = await thanked(page);
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardOpen);

  const { mono_invoice_id: invoice } = await invoiceOf(id);
  const left = page.waitForEvent('requestfailed');
  await page.getByRole('link', { name: uk.Checkout.cardContinue }).click();
  await left;
  await monoStub(`send/${invoice}/success`);
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardOpen);
  await back();
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardPaid);
});

test('an invoice whose answer was lost on the way is still paid from the thanks', async ({
  page,
}) => {
  // `payByCard`'s request alone: it carries the order's secret first.
  await page.route('**/cart', async (route) => {
    if (!/^\["[\w-]{22}",/.test(route.request().postData() ?? ''))
      return route.fallback();
    await route.fetch();
    return route.abort();
  });
  await fillCardOrder(page);
  const id = await placed(page, uk);

  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardOpen);
  const { mono_invoice_id: invoice } = await invoiceOf(id);
  await page.getByRole('link', { name: uk.Checkout.cardContinue }).click();
  await expect(page).toHaveURL(`http://127.0.0.1:4012/pay/${invoice}`);
});

// Task `payment-hardening`: the order is saved, its answer is not, and the shopper presses again.
test('an order whose answer was lost on the way is placed once', async ({
  page,
}) => {
  const phone = `+38067${String(Date.now()).slice(-7)}`;
  const { rows } = await database.query('select max(id) as last from orders');
  const since = async () =>
    (
      await database.query(
        'select phone from orders where id > $1 and phone = $2',
        [rows[0].last ?? 0, phone],
      )
    ).rows.length;

  await addSerum(page, '', uk);
  await page.getByLabel(uk.Checkout.settlement).fill('Бров');
  await page.getByRole('button', { name: /Бровари/ }).click();
  await page.getByRole('button', { name: /Відділення №1/ }).click();
  await fillContacts(page, uk);
  await page.getByLabel(uk.Checkout.phone).fill(phone);

  // `placeOrder`'s request alone, once: it carries the form.
  let lost = false;
  await page.route('**/cart', async (route) => {
    const carries = route.request().postDataBuffer()?.includes(phone.slice(-7));
    if (lost || !carries) return route.fallback();
    lost = true;
    await route.fetch();
    return route.abort();
  });
  await page.getByRole('button', { name: uk.Checkout.submit }).click();
  await expect(page.getByText(uk.Checkout.failed)).toBeVisible();
  expect(await since()).toBe(1);

  await placed(page, uk);
  expect(await since()).toBe(1);
});

test('a card the bank refused is told, tried again on a new invoice and paid', async ({
  page,
}) => {
  const first = await toMono(page);
  await page.getByRole('link', { name: 'Відмовити' }).click();
  const id = await thanked(page);
  await expect(page.getByRole('status')).toHaveText(
    uk.Checkout.cardFailedRetry,
  );
  expect(await order(id)).toMatchObject({ payment_status: 'failed' });

  await page.getByLabel(uk.Checkout.email).fill('olena@example.com');
  await page.getByRole('button', { name: uk.Checkout.cardRetry }).click();
  await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:4012\/pay\//);
  const second = new URL(page.url()).pathname.split('/')[2];
  expect(second).not.toBe(first);
  expect(await invoiceOf(id)).toEqual({
    mono_invoice_id: second,
    payment_status: 'awaiting',
  });

  await page.getByRole('link', { name: 'Оплатити' }).click();
  await thanked(page);
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardPaid);
  await expect(
    page.getByRole('button', { name: uk.Checkout.cardRetry }),
  ).toHaveCount(0);
  expect(await order(id)).toMatchObject({ payment_status: 'paid' });
});

// Task `mono-reconcile`: no webhook came, and what mono itself says still moves the order.
test('a webhook that was lost: the shopper’s return asks mono', async ({
  page,
}) => {
  const invoice = await toMono(page);
  await monoStub(`set/${invoice}/success`);
  await page.getByRole('link', { name: 'Пізніше' }).click();
  const id = await thanked(page);

  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardPaid);
  expect(await order(id)).toMatchObject({ payment_status: 'paid' });
});

test('an invoice that expired fails on the return and offers another try', async ({
  page,
}) => {
  const invoice = await toMono(page);
  await monoStub(`set/${invoice}/expired`);
  await page.getByRole('link', { name: 'Пізніше' }).click();
  const id = await thanked(page);

  await expect(page.getByRole('status')).toHaveText(
    uk.Checkout.cardFailedRetry,
  );
  await expect(
    page.getByRole('button', { name: uk.Checkout.cardRetry }),
  ).toBeVisible();
  expect(await order(id)).toMatchObject({ payment_status: 'failed' });
});

test('the daily cron settles an invoice nobody came back for, and only with its secret', async ({
  page,
  request,
}) => {
  const invoice = await toMono(page);
  await monoStub(`set/${invoice}/success`);
  // Older than what the cron leaves to the shopper's return.
  const { rows } = await database.query(
    "update orders set updated_at = now() - interval '1 hour' where mono_invoice_id = $1 returning id",
    [invoice],
  );
  const id = rows[0].id;

  expect((await request.get('/api/mono/reconcile')).status()).toBe(401);
  expect(await order(id)).toMatchObject({ payment_status: 'awaiting' });

  const answer = await request.get('/api/mono/reconcile', {
    headers: { Authorization: 'Bearer e2e-cron-only-not-a-real-secret' },
  });
  expect(answer.status()).toBe(200);
  expect(await answer.json()).toMatchObject({ moved: 1 });
  expect(await order(id)).toMatchObject({ payment_status: 'paid' });
});

test('waits for the bank’s word, and a refresh shows it', async ({ page }) => {
  const invoice = await toMono(page);
  await monoStub(`set/${invoice}/processing`);
  await page.getByRole('link', { name: 'Пізніше' }).click();
  await thanked(page);
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardWaiting);
  await expect(
    page.getByRole('link', { name: uk.Checkout.cardContinue }),
  ).toHaveAttribute('href', `http://127.0.0.1:4012/pay/${invoice}`);

  await fetch(`http://127.0.0.1:4012/send/${invoice}/success`);
  await page.getByRole('link', { name: uk.Checkout.refresh }).click();
  await expect(page.getByRole('status')).toHaveText(uk.Checkout.cardPaid);
});

test('a card mono makes no invoice for becomes a link', async ({ page }) => {
  await fillCardOrder(page, 'down@example.com');
  const id = await placed(page, uk);

  await expect(page.getByText(uk.Checkout.linkText)).toBeVisible();
  expect(await order(id)).toMatchObject({
    payment: 'link',
    payment_status: 'awaiting',
  });

  // Once the manager marks it paid, nobody promises a link any more.
  await database.query(
    "update orders set payment_status = 'paid' where id = $1",
    [id],
  );
  await page.reload();
  await expect(page.locator('h1')).toContainText(String(id));
  await expect(page.getByText(uk.Checkout.linkText)).toHaveCount(0);
});

// A card's own button (task `home-mockup`): from the list straight into the cart, and the focus on
// the link that took the button's place.
test('a card puts its product in the cart', async ({ page }) => {
  await page.goto(await serumCatalog());
  await page
    .getByRole('button', {
      name: uk.Product.addProduct.replace('{name}', product),
    })
    .click();
  await expect(
    page.getByRole('link', { name: new RegExp(`^${uk.Cart.title}, 1 `) }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: uk.Product.inCart, exact: true }),
  ).toBeFocused();
});

test('offers no prepayment while a line is made to order', async ({ page }) => {
  await page.goto('/product/e2e-cream');
  await page
    .getByRole('button', { name: uk.Product.addToCart, exact: true })
    .click();
  await page.getByRole('link', { name: uk.Product.goToCart }).click();
  await expect(
    page.getByRole('radio', { name: uk.Checkout.link }),
  ).toBeVisible();
  // Cash on delivery is not on offer at all for now.
  for (const way of [uk.Checkout.transfer, uk.Checkout.card, uk.Checkout.cod])
    await expect(page.getByRole('radio', { name: way })).toHaveCount(0);
  await expect(
    page.getByText('Переказ і картка на сайті — коли всі товари в наявності.'),
  ).toBeVisible();
});

test('names no order by an address without its secret', async ({ page }) => {
  for (const query of ['?order=1', `?t=${'x'.repeat(22)}`]) {
    await page.goto(`/cart/thanks${query}`);
    await expect(page.locator('h1')).toHaveText(
      `${uk.Checkout.thanks} ${uk.Checkout.placedNoNumber}`,
    );
  }
});

test('orders with the branch typed by hand when Nova Poshta is down', async ({
  page,
}) => {
  await addSerum(page, '', uk);
  await page.getByLabel(uk.Checkout.settlement).fill('Збій');
  await expect(page.getByText(uk.Checkout.unavailable)).toBeVisible();
  await page.getByLabel(uk.Checkout.settlement).fill('Бровари');
  await page.getByLabel(uk.Checkout.warehouse).fill('Відділення 1');
  await fillContacts(page, uk);
  const id = await placed(page, uk);

  expect(await order(id)).toMatchObject({
    settlement: 'Бровари',
    settlement_ref: null,
    warehouse_ref: null,
  });
});

// The fixes after the review of `cart-and-checkout` (task `cart-review-fixes`).
test('a place chosen after an invalid press loses its error', async ({
  page,
}) => {
  await addSerum(page, '', uk);
  await page.getByRole('button', { name: uk.Checkout.submit }).click();
  const settlement = page.getByLabel(uk.Checkout.settlement);
  await expect(settlement).toHaveAccessibleDescription(
    uk.Checkout.errors.choose,
  );

  await settlement.fill('Бров');
  await page.getByRole('button', { name: /Бровари/ }).click();
  await expect(settlement).toHaveAccessibleDescription('');
  await expect(settlement).not.toHaveAttribute('aria-invalid');
  const warehouse = page.getByLabel(uk.Checkout.warehouse);
  await expect(warehouse).toHaveAccessibleDescription(
    new RegExp(`${uk.Checkout.errors.choose}$`),
  );
  await page.getByRole('button', { name: /Відділення №1/ }).click();
  await expect(warehouse).toHaveAccessibleDescription('');
});

test('a line another tab added is told when its card does not come, and comes on a retry', async ({
  page,
  context,
}) => {
  await addSerum(page, '', uk);
  await page.getByLabel(uk.Checkout.firstName).fill('Олена');
  // The cart's server action is a POST to the page: it fails until unrouted.
  await page.route('**/cart', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.fallback(),
  );
  const other = await context.newPage();
  await other.goto('/product/e2e-cream');
  await other
    .getByRole('button', { name: uk.Product.addToCart, exact: true })
    .click();
  await other.close();

  await expect(
    page.getByRole('link', { name: new RegExp(`^${uk.Cart.title}, 2 `) }),
  ).toBeVisible();
  const notice = page
    .getByRole('alert')
    .filter({ has: page.getByRole('button', { name: uk.Cart.retry }) });
  await expect(notice).toContainText('1');
  await expect(page.getByLabel(uk.Checkout.firstName)).toHaveValue('Олена');

  await page.unroute('**/cart');
  await notice.getByRole('button', { name: uk.Cart.retry }).click();
  await expect(
    page.getByRole('button', {
      name: uk.Cart.more.replace('{name}', 'Крем E2E'),
    }),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(page.getByLabel(uk.Checkout.firstName)).toHaveValue('Олена');
});
