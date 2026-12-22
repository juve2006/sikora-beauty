---
id: adr-20261213-site-colours-from-the-admin
type: adr
status: accepted
date: 2026-12-13
domains:
  - storefront
paths:
  - src/lib/palette.ts
  - src/globals/site-colours.ts
  - src/lib/actions/site-colours.actions.ts
  - src/components/admin/colour-field.tsx
  - src/components/admin/colours-preview.tsx
  - "src/app/*/(shop)/layout.tsx"
  - "src/app/*/globals.css"
summary: The owner picks the storefront's main, background, shelf and highlight colours in «Кольори сайту»; palette() mixes every other token, the dark theme, the header's ground and the strip from them, a save is refused below WCAG AA, and the favicon, admin and error red keep the store's colours; refines the storefront look
reviewed_at: 2026-12-22
---
# The owner changes the storefront's two brand colours in the admin; every other colour is mixed from them

Refines adr-20261112-storefront-look-rosynaskin, now adr-20261222-storefront-look-plum: its palette stays the store's own and the default,
and the owner can now replace its two codes without a deploy.

Since task `new-look` (2026-12-22, adr-20261222-storefront-look-plum) the store's own colours are plum
`#4b1d3f` and pale lilac `#faf7fb`, and `globals.css` is `palette()`'s output for the store's four
exactly, not within 7 of 255. `palette()` mixes a fourth block, `mainGround` (`html .main-ground`): the
header, the footer and the skin type's question, on the main colour in both themes. The strip
(`topBar`) is mixed from the highlight. The save checks the hover on both. What does not follow her
colours, the favicon and the admin, is plum. The olive and the cream below are the colours of the time.

Since task `shelf-colours` (2026-12-21, the developer's word on the new home page) the owner picks
four: «Колір полиць» (`shelf`, `#b9a0de` by default), what products stand on, and «Акцент»
(`highlight`, `#f7a8bd`), the button to notice and, since task `product-shelf`, the ground of a shelf that
takes it. Two colours could not give them: the lavender mixed
from the plum and its page is a greyish pink. The text on both is the theme's text, as the main colour
on the shelf is not readable in every palette. A lighter shade of the shelf is a share of it over the
page (`bg-shelf/45`), not a third field, and the save checks the text on each share a block may take
(`SHADES` in `palette.ts`): a shade of two vivid colours can be darker than both (architecture review,
F1). At night the shelf is 40% of the colour over black, so white packs do not
stand on a glaring surface, and the highlight stays as it is. In code it is `highlight`: shadcn's
`accent` is the hover tint. Below, «the two colours» are the main one and the background, from which
the rest is mixed but the night's shelf and, since `new-look`, the strip.

## Context

On 2026-12-11 the client asked to be able to change the site's colours herself. The developer had
answered that only the brand colours change: the olive `#596653` (the top strip, buttons, links,
secondary text) and the cream `#f5f1e8` (the page). The storefront's look is about fifteen tokens in
three blocks of `src/app/[locale]/globals.css` — `:root`, `.dark`, `.top-bar` — hand-made from those
two (adr-20261112-storefront-look-rosynaskin, adr-20261112-header-strip-and-banner). The design was
approved at the gate on 2026-12-13 with every recommendation: two colours, a free choice refused when
text becomes hard to read, a preview, a dark theme derived from the same two, the owner alone.
Task `site-colours`.

## Decision

- **A global «Кольори сайту»** (`site-colours`, group «Сторінки»): «Основний колір» (`primary`) and
  «Колір фону» (`background`), each `#rrggbb` in lower case, picked with the browser's colour picker
  or typed. An empty field is the store's own colour (`STORE_COLOURS` in `src/lib/palette.ts`). Anyone
  reads it, as the storefront must; only the owner changes it (`isOwner`), as the payment details.
- **The rest is mixed, not chosen.** `palette()` in `src/lib/palette.ts` mixes every token of the
  three blocks from the two colours, black and white in sRGB. Its shares were fitted so that the
  store's own two give back the hand-made values of `globals.css` within 7 of 255 per channel;
  `tests/palette.test.ts` holds that. The dark theme is mixed from the same two. The red of errors
  (`--destructive`) is the store's, not hers: it keeps `globals.css`'s value in both themes.
- **Unreadable text is refused on save.** Since `shelf-colours` the shelf's shades and the highlight too;
  eight text pairs in each theme (text on the page, on cards,
  on buttons, secondary text on the page and on the pale block, hover text, error text on the page and
  on cards — the store's red against her colours, architecture review F1) and the strip's hover must
  reach 4.5 : 1 (WCAG AA); the save fails with the pairs and their ratios, on «Основний колір», which
  most pairs depend on. The admin's preview (`colours-preview.tsx`) mixes with the same `palette()`
  and shows both themes and the same messages before the save.
- **The storefront takes them from the shop layout.** `(shop)/layout.tsx` renders a `<style>` of
  `html:root`, `html.dark` and `html .top-bar` — more specific than `globals.css`'s selectors, so order
  does not matter — only while a colour is set. `globals.css` stays the default and the fallback: a
  read that fails (`next build` without a database, a Preview on Production's database before the
  migration) and a stored value that is not a colour both give the store's own colours, never a broken
  page; the log says why (`Site colours:`). Every storefront page, `/canvas` included, is under that layout.
- **A save reaches every page without a deploy**, by `revalidateStorefront`, as «Контакти» does.
- **What keeps the olive**: the favicon (`icon.svg`, cannot read CSS) and the admin's buttons
  (`custom.scss`). They are the store's brand,
  not the storefront's theme.

## Alternatives

- **CSS `color-mix()` in `globals.css` from two variables** — the browser would mix, so the server
  could not check contrast at the save, and the preview would need the same formulas twice.
- **Every token editable** — the owner would keep thirty values readable against each other; she
  asked for the colours, and the answer was the brand's two.
- **A few ready palettes to pick from** — safer, but not «сама»; at the gate, a free choice with a
  check.
- **A warning instead of a refusal** — text nobody can read would reach shoppers.
- **The `<style>` in the locale layout** — it does not read Payload; the shop layout already does, and
  holds every storefront page.

## Consequences

- `globals.css` and `palette(STORE_COLOURS)` must agree: a change of the store's default face changes
  both, or `tests/palette.test.ts` fails. A new colour token that should follow the owner's colours
  needs its mix in `palette()`.
- Raw colours gain a place: `src/lib/palette.ts` holds the store's two codes (convention
  storefront-components).
- The colours are per store, not per language: the global is not localised.
- Undoing a choice: empty every field and save — the store's colours return. Undoing the feature: the
  migration `20261213_110726_site_colours`'s `down` drops the table; without a row the layout emits
  nothing. Undoing the shelf and the highlight alone: `20261221_191508_shelf_colours`'s `down` drops
  their two columns.
