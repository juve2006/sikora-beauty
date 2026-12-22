import 'server-only';

import config from '@payload-config';
import { getPayload } from 'payload';

import { invoiceStatus, settle } from '@/lib/monobank';
import {
  cardPayUrl,
  cardRetryable,
  movesTo,
  nobodyPaidYet,
} from '@/lib/orders';
import { whatFailed } from '@/lib/utils';
import type { PaymentDetails } from '@/types';

// The store's account a transfer goes to, once all three are filled in: none until then, and the
// checkout does not offer a transfer.
export const getPaymentDetails = async (): Promise<
  PaymentDetails | undefined
> => {
  const payload = await getPayload({ config });
  const { recipient, iban, code } = await payload.findGlobal({
    slug: 'payment-details',
    depth: 0,
    overrideAccess: false,
  });
  return recipient?.trim() && iban && code
    ? { recipient: recipient.trim(), iban, code }
    : undefined;
};

// The order a return token names, for the thank-you page and for `placeOrder`, whose form may have
// placed it already: its number, sum and payment, and whether it still waits to be paid — not once
// paid or cancelled, so a link kept for later asks for no money the store would send back. For a
// card, where its payment stands, whether monobank's invoice was made and, while it waits to be
// paid, the page to pay it on. Access is skipped on purpose — no rule lets an anonymous visitor
// read an order, and the token's field is closed to every reader but this one — so whatever
// `select` adds, anyone holding the link reads (RULES.md).
export const getPlacedOrder = async (token: string) => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'orders',
    where: { returnToken: { equals: token } },
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: true,
    select: {
      total: true,
      payment: true,
      status: true,
      paymentStatus: true,
      monoInvoiceId: true,
      monoPageUrl: true,
      createdAt: true,
    },
  });
  const order = docs[0];
  return (
    order && {
      number: order.id,
      total: order.total,
      payment: order.payment,
      paymentStatus: order.paymentStatus,
      cancelled: order.status === 'cancelled',
      invoiced: Boolean(order.monoInvoiceId),
      payable:
        order.paymentStatus === 'awaiting' && order.status !== 'cancelled',
      payUrl: cardPayUrl(order),
      retry: cardRetryable(order),
    }
  );
};

// Back from monobank's page, before the webhook or with it lost: mono itself is asked, for at most
// three seconds, and its word, answered here too, moves the order as the webhook's would. A card that
// failed is asked of as well: it may be paid since. Nothing here may spoil the page: no answer leaves
// the order as it is. Access is skipped as above, and only the invoice is
// selected, for mono.
export const checkCard = async (token: string) => {
  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({
      collection: 'orders',
      where: {
        and: [
          { returnToken: { equals: token } },
          { payment: { equals: 'card' } },
          { paymentStatus: { in: movesTo('paid') } },
          { status: { not_equals: 'cancelled' } },
          { monoInvoiceId: { exists: true } },
        ],
      },
      depth: 0,
      limit: 1,
      pagination: false,
      overrideAccess: true,
      select: { monoInvoiceId: true },
    });
    const invoiceId = docs[0]?.monoInvoiceId;
    if (!invoiceId) return;
    const { status } = await invoiceStatus(invoiceId, 3_000);
    await settle(payload, invoiceId, status);
    return status;
  } catch (error) {
    console.error('monobank:', whatFailed(error));
  }
};

// The order as the thank-you page shows it, read once mono was asked of a card that may yet be paid:
// whatever came of that, the webhook may have moved it meanwhile. `invoiceOpen` is mono's word that
// nobody has paid yet, on an invoice whose page is known.
export const getReturnedOrder = async (token: string) => {
  const status = await checkCard(token);
  const order = await getPlacedOrder(token);
  return (
    order && {
      ...order,
      invoiceOpen: Boolean(order.payUrl) && nobodyPaidYet(status),
    }
  );
};
