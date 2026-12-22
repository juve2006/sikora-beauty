---
id: adr-20261222-storefront-look-plum
type: adr
status: accepted
date: 2026-12-22
domains:
  - storefront
paths:
  - "src/app/*/globals.css"
  - "src/app/*/layout.tsx"
  - "src/app/*/icon.svg"
  - components.json
  - postcss.config.mjs
  - "src/components/shared/**"
  - "src/components/ui/**"
  - src/lib/wordmark.ts
  - src/lib/palette.ts
  - src/collections/categories.ts
  - src/lib/actions/category.actions.ts
supersedes: adr-20261112-storefront-look-rosynaskin
summary: "Storefront look: plum on a pale lilac page, lavender shelves and pink for notice, one typeface (Onest), header and footer on .main-ground and the strip on .top-bar in both themes, the two-row logo, and what the header's menu offers; supersedes the olive and cream"
reviewed_at: 2026-12-22
---
# The storefront is plum on a pale lilac page in one typeface, with its header and footer on the main colour

Supersedes adr-20261112-storefront-look-rosynaskin, whose olive, cream and serif this replaces; its
mechanics and its menu stay and are repeated below. Refines adr-20261112-header-strip-and-banner: the
strip is pink, not olive, and the header under it stands on the main colour, not on the page's.
Refines adr-20261213-site-colours-from-the-admin: the store's own four colours, and what `palette()`
mixes from them. Task `new-look`.

## Context

In December 2026 the client was shown several palettes, logos and home pages, and approved one
combined mock-up on 2026-12-21: a plum header that runs into the question «Який у вас тип шкіри?»,
products on lavender shelves, pink for what to notice, one typeface, a logo in two rows. Its blocks
were built first and shipped in the old colours (tasks `shelf-colours`, `product-shelf`,
`skin-type-block`); this is the change of face. The developer decided: the new look on the whole
site, the layout of the catalog, a product, the cart and the account unchanged; at the gate on
2026-12-22, the tagline «YOUR BEAUTY EDIT.» goes from under the logo, as on the mock-up.

## Decision

- **Unchanged mechanics.** Tailwind CSS v4 through `@tailwindcss/postcss` and shadcn/ui (`radix-nova`,
  `components.json`), its components in `src/components/ui/`, ours to edit. One stylesheet,
  `src/app/[locale]/globals.css`, imported only by the locale layout, so Tailwind never reaches
  Payload's admin. Colours and the radius are shadcn's variables there: `:root` light, `.dark` dark,
  mapped by `@theme inline`; text keeps WCAG AA against its background. Two themes without a
  dependency: an inline script in `<head>` sets `dark` on `<html>` before the first paint, from
  `localStorage.theme` or `prefers-color-scheme`; `ThemeToggle` flips and stores it.
- **The palette** is four colours, `STORE_COLOURS` in `src/lib/palette.ts`: plum `#4b1d3f` (main), pale
  lilac `#faf7fb` (page), lavender `#b9a0de` (shelf), pink `#f7a8bd` (highlight). Every other value in
  `globals.css` is `palette()`'s, written there exactly, not tuned by hand; a test compares them.
- **Two grounds are the same in both themes**, each a token scope in `globals.css`, like `.dark`, that
  renames the generic tokens for what stands on it. `.main-ground`, plum with the page's colour as
  text: the header, the footer and the question of the skin type block, which so runs into the header.
  A menu's panel opens inside the header, not in a portal, so it is plum too; the phone's sheet, in a
  portal, takes the scope itself. `.top-bar`, the
  highlight with dark text: the strip over the header.
- **One typeface**, Onest through `next/font/google` with the `cyrillic` subset. `--font-heading`
  stays a token and points at it; the blocks' headings are `font-medium`, the big ones
  `tracking-tighter`.
- **The logo** is two rows, ROSYNA over SKIN, one path (`src/lib/wordmark.ts`): the header's, the
  footer's, an order's documents'. The header's is 88 px wide on a phone, so the header, which stays in
  view, is no taller than before. The favicon is its R and S on plum.
- **Blocks.** «Бренди» is every brand's name in big words with its number of products, the largest
  first (`BrandNames`); the logos stay on `/brands` and a brand's page. «Консультація» is a lavender
  field, and the last on a page it stands on the footer. That field, and the question when it opens a
  page, carry their ground to the window's edges by `bleed-*`, as the header and the footer reach there.
- **The header's menu, as before**: Каталог (the zones with their categories), Бренди, the care finder
  when it is on, every zone marked «Окремий пункт меню» (`menuItem` on `categories`) as an item of its
  own, Про ROSYNASKIN, Блог and Консультація, which opens the consultation's dialog (below `md` a
  button in the header). A marked zone stays in Каталог and in the footer too. The skin concerns and
  the collections are hidden by `SHOW_CONCERNS_AND_COLLECTIONS = false`, not deleted; their pages and
  filters work. The menu is the header's from `md`, below it a sheet; from `xl` the logo, the menu,
  centred, and the icons share one row: search, favorites, the account, the cart.

## Alternatives

- **The header on `bg-primary`** — in the dark theme `--primary` is light, and the header would become
  a light band.
- **The menu's panels on the page's colours inside the plum header** — an exception in the selector
  lists of `:root` and `.dark`, for a panel the mock-up does not show.
- **Playfair Display kept for some headings** — the mock-up has one typeface; the second was a
  download on the first visit.
- **Logos in «Бренди»**, a row with arrows the client had asked for in December — the mock-up she then
  approved has names.
- **Hand-tuned shades in `globals.css`**, as the olive's were — `palette()` had to be fitted to them,
  within 7 of 255; now there is one source.

## Consequences

- A change of face is still four values in `STORE_COLOURS`, `palette()`'s output in `globals.css`, and
  the raw colours that cannot read CSS: `src/app/[locale]/icon.svg` and
  `src/app/(payload)/custom.scss` (convention-storefront-components).
- A colour saved in «Кольори сайту» lies over the store's own, so a store that saved the olive keeps
  it until the owner empties the field (docs/deploy.md, step 29).
- A new token a component reads on the header, the footer or the question needs a value in
  `mainGround`, or it follows the page's theme there.
- `highlight` is now the strip's ground on every page, not only a button and a shelf.
- Taking it back is a `git revert`: nothing in the database changed.
