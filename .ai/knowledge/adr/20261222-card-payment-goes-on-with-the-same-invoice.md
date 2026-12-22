---
id: adr-20261222-card-payment-goes-on-with-the-same-invoice
type: adr
status: accepted
date: 2026-12-22
domains: []
paths:
  - src/lib/monobank.ts
  - src/lib/actions/card.actions.ts
  - src/lib/actions/payment.actions.ts
  - src/collections/orders.ts
  - src/lib/telegram.ts
  - "src/app/*/(shop)/cart/**"
  - tests/monobank.test.ts
  - tests/payment-details.test.ts
  - tests/to-mono.test.ts
  - tests/e2e/checkout.spec.ts
  - src/lib/to-mono.ts
  - src/lib/orders.ts
summary: Why an order keeps the page its monobank invoice is paid on, so a shopper who left it goes on with the same invoice and «Back» leads to the order; why the return and the cron ask of failed cards too, and money for a cancelled order is told as money to give back
reviewed_at: 2026-12-22
---
# A shopper who left monobank's page goes on with the same invoice, whose page the order keeps; money for a cancelled order is told apart, and a failed card is asked of again

Refines adr-20261106-card-payment-on-monobanks-page (what the order keeps of an invoice, what the
thank-you page offers, what Telegram says) and adr-20261109-card-reconciliation (whom the return and
the cron ask of). Source: task `card-return`, the developer's approval at its gate of 2026-12-22.

## Context

- mono gives an invoice's page once, in `invoice/create`; `invoice/status` does not repeat it, and its
  form is not documented. mono leads back to the store only once a payment ended, well or badly.
- So «Back» from mono's page led to `/cart`, already emptied, with no word of the order; the
  thank-you page of an open invoice said only that the bank was being waited for; and an invoice whose
  answer was lost on its way to the browser could not be paid at all. A second invoice was refused, and
  has to be: two open ones could both be paid.
- An invoice lives for 24 hours, whatever becomes of its order meanwhile.
- mono's documentation does not say whether an invoice takes another card after `failure`, nor what
  status it has while nobody has paid; `created` is taken for that, by its name.

## Decision

- **The order keeps the page.** `orders.monoPageUrl`, «Сторінка оплати mono», written by the statement
  that keeps the invoice and never apart from it. Staff read it and may send it to a shopper on the
  phone: that payment settles the order itself, which a link made in mono's cabinet never does. Nobody
  changes it. `monoInvoice` takes a web address alone, as it becomes a link.
- **The thank-you page offers it** to whoever holds the order's secret, while the order is `awaiting`
  and `new` or `confirmed` (`cardPayUrl`): «Продовжити оплату». Money for one already sent may have been
  taken another way, and nobody can mark a card's order paid by hand. When mono, asked on the return, says `created`, the page says
  the order is not paid yet and that button leads; on any other word, or none, it says the bank is
  waited for, as before, and the button stands second, for a shopper who left halfway.
- **«Back» leads to the order.** Before leaving for mono the checkout puts `/cart/thanks?t=<token>` in
  the place of `/cart` in the browser's history. A page the browser brings back from its memory is read
  again (`src/lib/to-mono.ts`), the checkout's and the thank-you page's alike: it would show the form as
  it was left, its button dead, or a paid order as unpaid.
- **A failed card is asked of too**, by the return, unless its order is cancelled, and by the cron: a
  `success` after a `failure` whose webhook was lost left a paid order «Не пройшла» for good. The cron
  asks of them by a query of its own, the 20 oldest whose order changed in the last two days: an invoice
  lives for one, and a run may be missed.
- **Money for a cancelled order** still makes it paid, as it is; `settle` reads the order's status from
  the row its statement returns, and Telegram says «СКАСОВАНЕ … поверніть гроші в кабінеті mono».
- **The order's cancelling does not close its invoice.**

## Alternatives

- **A new invoice each time**, or the old one closed by `invoice/remove` and a new one made. Two
  invoices a shopper may both pay, or a gap between two requests in which the old one is.
- **The page's address built from the invoice's id.** mono does not document its form.
- **The address kept in the browser.** Lost with the very answer that carried it, and on another device.
- **The thank-you page first, which then leaves for mono itself.** A page more before paying, and «Back»
  would throw the shopper to mono again.
- **mono in a new tab.** Phones block a window opened after a request.
- **Failed cards in the cron's one query.** Failed is where most stay: the oldest 20 would hold every
  place for a week, and nobody would ask of the ones that wait.
- **`invoice/remove` when a manager cancels an order.** A request to mono inside a save in the admin, and
  orders would depend on payments, against ARCHITECTURE. The shopper may still have paid a moment
  before, so the message is needed either way.
- **mono's page in a letter to the shopper.** The store does not keep the receipt's address.

## Consequences

- A shopper who closed the tab has no way back of their own: the manager sends them the page.
- An order placed before this has no page kept, and its thanks are as they were; so are they for a card
  already paid, failed or cancelled.
- The thank-you page of a failed card asks mono on each visit, for at most three seconds.
- Were an unpaid invoice's status not `created`, the page would say that the bank is waited for, and
  still offer the payment.
- `failed → paid` on a cancelled order is told as money to give back too, whoever hears of it first.
- Undoing it is a revert and a redeploy; the column may stay.
