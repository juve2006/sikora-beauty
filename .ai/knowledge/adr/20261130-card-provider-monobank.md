---
id: adr-20261130-card-provider-monobank
type: adr
status: accepted
date: 2026-11-30
domains: []
paths:
  - src/lib/monobank.ts
  - src/lib/actions/card.actions.ts
summary: "Why cards go through monobank alone, not LiqPay, Platon or WayForPay, though the seller banks at PrivatBank: the same fee, a signed and retried webhook, receipts and return receipts from the basket"
reviewed_at: 2026-11-30
---
# Cards are paid through monobank alone, though the seller banks at PrivatBank

Refines adr-20261028-monobank-and-cash-on-delivery: its alternatives left the provider to follow the
owner's bank, and the developer chose monobank on 2026-11-06 although that bank is PrivatBank,
LiqPay's. Written down on 2026-11-30 from the research of 2026-11-06
(`.ai/specs/sikora-beauty/research.md`, «Paying ahead: mono, LiqPay, Platon and a transfer») and the
developer's reasons of that day.

## Context

- The seller's ФОП account is at PrivatBank. monobank connects a ФОП only through a mono ФОП
  account; LiqPay pays out to an account at any bank.
- The fee is the same at mono and LiqPay: 1.3% a transaction, 2% for a foreign card. Platon's, seen
  only in search snippets, is 2.0–2.5%.
- A card payment for goods bought online needs a fiscal receipt: single-tax groups 2 and 3 are not
  exempt. Checkbox costs 348 UAH a month a register.
- Only the provider's webhook moves a card's payment (adr-20261106-card-payment-on-monobanks-page),
  so its signature and its retries decide whether a forged or lost event can mark an order paid.
- cosmetika.com.ua, the distributor, takes cards through mono beside cash on delivery.

## Decision

- monobank internet acquiring is the store's only card provider. The seller opens a mono ФОП account
  and links Checkbox in the mono web cabinet.
- A transfer to her PrivatBank ФОП account stays beside it, before the mono account opens and after
  (adr-20261106-transfer-to-the-store-account).
- No second card provider: neither the fee nor card coverage asks for one, and an order whose invoice
  mono does not make falls back to a payment link (adr-20261106-card-payment-on-monobanks-page).

Why monobank:

- The webhook is signed with ECDSA over the raw body by a key the merchant fetches from mono, and is
  retried up to three times; the latest `modifiedDate` wins, and `GET /invoice/status` reconciles an
  invoice whose event never came.
- With Checkbox linked, mono issues the receipt from the invoice's basket, and a refund's `items` make
  the return receipt: no fiscal code of ours and no goods kept by hand in a cabinet.
- A test token, open to any monobank client, takes test cards and moves no money, so card payment
  could be built before the seller's account existed.

## Alternatives

- **LiqPay (PrivatBank)** — rejected, although it would have kept the seller at her own bank. The
  fee is the same; its signature is a shared-secret hash whose docs disagree with themselves
  (SHA3-256 in the text, SHA-1 in the samples and SDKs), and callback retries are not documented. As
  the developer read it on 2026-11-06, its pRRO receipt needs the goods entered by hand in its
  cabinet, and return receipts are made by hand.
- **Platon** (behind sisters.co.ua) — rejected: a higher fee, unconfirmed, and onboarding through a
  manager. As the developer read it on 2026-11-06, its callback is signed with MD5 over fields that
  include neither the amount nor the status, and its status request needs a fixed IP.
- **WayForPay** — not compared on 2026-11-06; adr-20261028-monobank-and-cash-on-delivery had called
  it equivalent.

## Consequences

- Real card payments start only once the seller has a mono ФОП account with Checkbox linked
  (348 UAH a month); until then a card takes test cards alone.
- `src/lib/monobank.ts` and `src/lib/actions/card.actions.ts` speak mono's API alone. Another
  provider means a new invoice call, a new webhook with its signature check, and new reconciliation.
- The two claims "as the developer read it on 2026-11-06" are not in research.md; check them against
  LiqPay's and Platon's documentation before reopening the choice.
