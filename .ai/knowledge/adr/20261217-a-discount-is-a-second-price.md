---
id: adr-20261217-a-discount-is-a-second-price
type: adr
status: accepted
date: 2026-12-17
domains:
  - storefront
  - orders
paths:
  - src/collections/products.ts
  - src/components/shared/product/product-price.tsx
  - src/lib/prices.ts
  - src/lib/product-page.ts
summary: A product's discount is salePrice, a second price the owner types, paid while set and checked above 0 and below the price on every save and in the price list; paidPrice, the catalog's, is the one answer to what a product costs, and the regular price shows crossed out
reviewed_at: 2026-12-17
---
# A discount is a second price the owner types, paid while it is set and checked above 0 and below the price

## Context

The client asked for a discount on a product: the regular price crossed out beside the new one, and
in the admin «you enter the new price». Their reference shows «1 148₴ ~~1 350₴~~»: the new price bold,
the old one grey and struck through, no percentage. Until now a product had one price, `price`, in
integer kopiyky (RULES.md), the owner's alone (`ownerOnly`), and every place that charges, sorts or
shows read it. `placeOrder` reprices each order from the database and refuses one whose sum differs
from the sum the shopper was shown, which turns any place that forgets the discount into «the cart
changed» rather than a wrong charge. adr-20261112-header-strip-and-banner left «Акції» an owner's page
because no product had a discount then; it still is one.

## Decision

- `products.salePrice`, «Ціна зі знижкою, грн», beside the price: in kopiyky, entered in hryvnias
  through the same admin field, the owner's alone, empty for no discount. Set, the discount runs;
  cleared, it ends. A restore by the cosmetologist keeps the current one (`keepOnRestore`).
- A discount is above 0 — 0 would give the product away; a discount ends by clearing the field —
  and below the price. At publishing the field's validation says so beside it; the collection hook
  `saleBelowPrice` refuses it on every save, a draft's, a bulk edit's and the price list's too,
  comparing the values the save leaves. The price list's file has no discount column, so a row
  that puts a price at or below a running discount is an error (`planPrices`) and the whole file is
  refused, as any other error refuses it.
- `paidPrice` in `src/lib/product-page.ts`, the catalog's, is the one answer to «what does one
  cost»: the discount while it is set, above 0 and below the price, else the price. Orders import it
  from the catalog, as they depend on it, never the other way round. An order's lines and total (`priceOrder`), a card's
  price and with it the cart's shown sum, the listing's price sort and the JSON-LD offer all take it.
  The order keeps the price paid in its snapshot, so mono, the documents and Telegram need nothing.
- `cardPrices` gives a card `regularPrice` only while a discount runs, and `ProductPrice` shows it in
  `<s>`, smaller and muted, after the price paid, with «Ціна без знижки:» / «Regular price:» for a
  screen reader: `<s>` is not announced. The product page, the cards, the search's suggestions and the
  cart's line show it.

## Alternatives

- **An «old price» field, compare-at, with `price` the one paid** — the money's path would not change
  at all, but starting a discount takes two edits, and an old price forgotten after the sale lies: the
  price list lowers the price later and the site shows a discount that never was, a misleading claim.
  The price list would also end a sale silently by overwriting the price paid.
- **A percentage** — the client asked to type the new price, and a percentage rounds into prices like
  1147,50 where the owner expected a round one.
- **Start and end dates, a «−15%» badge, a `/collection/sale` list, a discount column in the price
  list** — none was asked for; each is a task of its own once discounts are in use.

## Consequences

- Any new place that charges, sorts or shows a product's price reads it through `paidPrice` or
  `cardPrices`, never `price` alone; one that forgets is caught at checkout as a changed cart.
- A discount ends only by hand: the owner clears the field.
- The column is a migration (`20261217_164025_product_sale_price`); a Preview shares Production's
  database without migrating, so a Preview built before the merge fails where it reads products.
