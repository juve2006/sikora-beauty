---
id: adr-20261222-an-order-is-saved-only-as-it-was-read
type: adr
status: accepted
date: 2026-12-22
domains: []
paths:
  - src/collections/orders.ts
  - src/lib/monobank.ts
  - src/lib/novaposhta.ts
  - src/lib/actions/card.actions.ts
  - tests/orders.test.ts
  - tests/e2e/waybill.spec.ts
summary: "Why the last beforeChange hook on orders holds the row only as Payload read it and refuses the save otherwise: Payload writes the whole row back, and would undo monobank's word, a waybill or a parcel's status written meanwhile past it"
reviewed_at: 2026-12-22
---
# An order is saved through Payload only as it was read, by a conditional statement in the last hook; a save that came second is refused

Refines adr-20261028-own-orders-collection (who writes an order) and adr-20261109-card-reconciliation,
whose `settle` writes past Payload in one statement. Source: task `payment-hardening`, the developer's
approval at its gate of 2026-12-22.

## Context

- Payload updates a document by reading it, running the hooks and writing the whole row back from what
  it read. `overrideAccess` and field access do not matter: a field nobody may change is written as it
  was read.
- monobank's webhook, the shopper's return, the reconciliation, the waybill's button and the parcels'
  cron write orders past Payload, one conditional statement each. One that landed between a manager's
  read and write was undone in silence: on a real database a payment «Оплачено» fell back to «Очікує»,
  and neither the hook nor the admin noticed. The same way a waybill's number could go, and with it the
  guard against a second waybill.
- mono sends a webhook once the shopper has paid, which is when a manager opens the order.

## Decision

- **`keepNewer`, the last `beforeChange` hook on `orders`**, runs `UPDATE orders SET updated_at = now
  WHERE id = ? AND updated_at = <as read> RETURNING` in the save's own transaction. No row: the save is
  refused with 409 and «Замовлення щойно змінилося. Оновіть сторінку й збережіть ще раз», and nothing is
  written.
- **A row found is held** until the save commits, so whoever writes past Payload meanwhile waits for it
  and lands on top: their statement asks the row again and finds what they need or nothing.
- **`updatedAt` is the version.** Every write past Payload sets it: `settle`, `payByCard`, and
  `src/lib/novaposhta.ts`'s. One that did not would be undone again.
- **Last, and only on an update.** A hook after it would work while the row is held; a new order has no
  row to hold.

## Alternatives

- **`payload.db.updateOne` with only the changed fields instead of Payload's update.** The admin saves
  through Payload, so its write would have to be replaced.
- **Writing the payment again after the save** (`afterChange`). For a moment the order reads unpaid, and
  what the save overwrote has to be known.
- **A row lock before Payload reads**, in `beforeOperation`. The save would never be refused, but the row
  would be held across Payload's reads, and adr-20261103-customer-accounts shows what that does to the
  pool.
- **A `version` column.** A migration and a second thing to remember in every statement; `updatedAt` is
  there and is set already.
- **Merging silently, as `src/lib/auth-writes.ts` does for accounts.** There a person never sees the
  clash and could not solve it. Here the manager should: they are marking paid an order that just was.
- **Payload's document locking.** It tells two managers of each other, and knows nothing of a webhook.

## Consequences

- A manager is asked to reload now and then, and types their note again.
- Two managers' saves at the same moment: one is refused. A form left open for an hour is not: Payload
  reads the order anew at the save, so it still writes the form's fields over a colleague's.
- A new hook on `orders` goes before `keepNewer`; a new statement past Payload sets `updatedAt`.
- The hold lasts from the hook to the commit and asks the pool for no second client: checked with a
  pool of one.
- Undoing it is a revert and a redeploy; there is no migration.
