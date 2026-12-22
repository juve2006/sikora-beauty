import type { Metadata } from 'next';
import { hasLocale } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import OrderPlaced from './order-placed';
import { routing } from '@/i18n/routing';
import { currentCustomer } from '@/lib/actions/customer.actions';
import {
  getPaymentDetails,
  getReturnedOrder,
} from '@/lib/actions/payment.actions';
import { returnToken } from '@/lib/validators';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
};

// Rendered on every request and never at build: the layout's header reads Payload, and `next build`
// has no database (RULES.md).
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: 'Checkout' });
  return { title: t('thanks'), robots: { index: false } };
}

// Where a card stands, as the shopper is back from monobank's page: paid; open, as mono says nobody
// has paid yet; waiting for the bank's word, as neither its webhook nor mono itself has said yet; or
// not paid — failed, or never sent to
// mono, as the browser left before the invoice — and the shopper tries again or the manager calls. A
// cancelled or refunded order says no more.
const cardState = (
  order: NonNullable<Awaited<ReturnType<typeof getReturnedOrder>>>,
) => {
  if (order.cancelled || order.paymentStatus === 'refunded') return undefined;
  if (order.paymentStatus === 'paid') return 'paid';
  if (order.paymentStatus !== 'awaiting' || !order.invoiced) return 'failed';
  return order.invoiceOpen ? 'open' : 'waiting';
};

// Where the checkout leads once the order is placed. The address carries the order's secret, never
// its number: by the secret the page reads the order's number, sum and payment, and for a transfer
// still to be paid the store's account. Without it, or with one no order has, the thanks name no order: a number
// typed in the address tells nobody anything.
const ThanksPage = async ({ params, searchParams }: Props) => {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const token = returnToken.safeParse((await searchParams).t).data;
  const order = token ? await getReturnedOrder(token) : undefined;
  const details =
    order?.payment === 'transfer' && order.payable
      ? await getPaymentDetails()
      : undefined;
  const customer = order?.retry ? await currentCustomer() : null;
  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 pb-16 sm:px-6 lg:px-16">
      <OrderPlaced
        number={order?.number}
        transfer={order && details && { details, total: order.total }}
        card={order?.payment === 'card' ? cardState(order) : undefined}
        again={token && `?t=${token}`}
        payUrl={order?.payUrl}
        retry={
          token && order?.retry ? { token, email: customer?.email } : undefined
        }
        link={order?.payment === 'link' && order.payable}
      />
    </main>
  );
};

export default ThanksPage;
