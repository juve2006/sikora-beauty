---
id: adr-20261213-order-documents-printed-from-the-admin
type: adr
status: accepted
date: 2026-12-13
domains:
  - orders
paths:
  - src/lib/order-documents.ts
  - src/components/admin/order-documents.tsx
summary: Why the packing slip and the sales invoice are HTML pages an admin-only GET endpoint on orders answers and the browser prints, numbered by the order, dated the day printed and not stored, without VAT
reviewed_at: 2026-12-13
---
# The store's own documents of an order — a packing slip and a sales invoice — are HTML pages the admin opens and the browser prints

## Context

The manager puts a list of what the parcel holds into it, and a ФОП hands goods over to the shopper
with a «видаткова накладна». Both were written by hand. The order already holds everything they
need: the shopper's name, phone and NP warehouse, the order lines with the prices they were sold
at, the total, the payment; and the global `payment-details` holds the ФОП's name, РНОКПП and
IBAN. Nova Poshta's waybill is another document, printed in Nova Poshta's cabinet
(adr-20261109-waybills-and-prepayment-only-start). Source: task `order-delivery-note`, the
developer's answers of 2026-12-13.

## Decision

- **Two documents, from the order's page.** A sidebar field «Документи» (`OrderDocuments`) links
  «Пакувальний лист» and «Видаткова накладна», each in a new tab; an order not yet saved has none.
- **An HTML page, printed by the browser.** `GET /api/orders/:id/document/:kind`, `kind`
  `packing-slip` or `sales-invoice`, an endpoint of the `orders` collection, answers a whole page
  for A4 with a «Друкувати» button that does not print. `src/lib/order-documents.ts` builds it,
  pure; every value is escaped (`markup`), as the shopper typed most of them.
- **For an admin role alone.** The pages carry the shopper's name, phone and address: `hasRole`
  before anything is read, then the order through `findByID` with `overrideAccess: false` and the
  user; 403, 404 or 409 as a short page; `Cache-Control: no-store`. A GET writes nothing.
- **The packing slip** — the wordmark, the order's number and date, the shopper, the NP warehouse,
  the lines with quantities, prices and sums, the total and the payment. Nothing of the store's
  accounts, the manager's note, the statuses or the mono invoice.
- **The sales invoice** — numbered by the order (`№ <order id>`), dated the day it is opened, at
  Kyiv's time; the manager may change the date on the page before printing, and it is not stored.
  Supplier: the payment details' recipient, the code named by its length («РНОКПП» for 10 digits,
  «ЄДРПОУ» for 8), and the IBAN when there is one; no address. «Покупець»: the shopper's surname, name and phone. Lines in «шт.», sums with kopiyky, «Разом», «Без
  ПДВ» (the ФОП pays no VAT), the total in Ukrainian words (`hryvniasInWords`), «Відпустив» and
  «Отримав». Two copies, a page each. Without the recipient or the code it is not made: 409 and a
  page that names «Продажі → Реквізити для оплати».

## Alternatives

- **A PDF made on the server** (a PDF library, or a headless browser) — a dependency, fonts with
  Cyrillic to ship, and a function heavier than the page; the browser already prints A4 and saves
  a PDF.
- **The sales invoice's own number sequence and a stored date** — a column, a migration and a write on
  opening a document, so a GET with a side effect or a button to issue it; the order's number is
  already unique and is what the manager and the shopper name the order by.
- **A custom admin view** — Payload's chrome around a page meant for paper, and a view is open to
  anyone unless it checks the role (RULES.md); an endpoint answers the page alone.
- **The documents mailed to the shopper** — not asked for; a fiscal receipt for a card is
  Checkbox's, on monobank's side.
- **Nova Poshta's cabinet** — prints the waybill only, not what is in the parcel or the ФОП's
  sales invoice.

## Consequences

- The date printed is the day the page was opened: a reprint on another day shows that day unless
  the manager types the old one.
- Sales invoice numbers follow order numbers, with their gaps.
- A change of the ФОП's name, code or IBAN reaches every sales invoice printed afterwards, old
  orders' too: nothing about a printed sales invoice is kept.
- The fields are the developer's choice. A field the accountant asks for — an address, a name
  beside «Відпустив» — is a change to `salesInvoice`; becoming a VAT payer is a new decision.
- A sales invoice prints for an order in any status; whether to hand goods over is the manager's call.
