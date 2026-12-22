---
id: convention-storefront-components
type: convention
status: active
domains:
  - storefront
paths:
  - "src/app/*/(shop)/**"
  - "src/app/*/icon.svg"
  - ".claude/skills/shadcn/**"
  - ".agents/skills/shadcn/**"
  - skills-lock.json
  - components.json
  - "public/samples/**"
  - "src/components/shared/**"
  - "src/components/ui/**"
summary: "What a storefront component may, must and must not do: tokens only, both themes, strings from messages, on /canvas; how shadcn components and its agent skill are added"
reviewed_at: 2026-12-22
---
# Storefront components take their look from the theme tokens

## Practice

What every storefront component — `src/components/shared/**`, `src/components/ui/**`, and the
pages and components under `src/app/[locale]/` — may, must and must not do. `src/components/admin/`
is not the storefront: it is Payload's admin, on Payload's UI.

```
Storefront component (src/components/shared/**, src/components/ui/**, src/app/[locale]/**)

MAY:      compose src/components/ui/* (shadcn); edit a ui/* file in place when the design needs it
MUST:     take colours, fonts and radii from the theme tokens in src/app/[locale]/globals.css;
          work in the light and the dark theme; take every UI string from messages/;
          appear in /canvas in every variant and state; work at 360 px and on desktop,
          in both locales
MUST NOT: use a raw colour, font or radius value; import from @payloadcms/ui; read Payload
          outside a server component, except through a server action in src/lib/actions/
          (suggestProducts, adr-20261031-search-in-memory; productCards,
          adr-20261031-favorites-in-the-browser; placeOrder, findSettlements, findWarehouses,
          adr-20261101-cart-and-checkout; the account's forms in account.actions.ts,
          adr-20261103-customer-accounts; isSignedIn on a click, adr-20261103-phone-sign-in) or
          AdminLink's /api/users/me
          (adr-20261030-header-menu-and-pages-from-payload)
```

- A block whose text takes another token renames `--foreground` and `--muted-foreground` for what is
  inside (`ConsultationBlock`, on the shelf's colour), so a component in it reads without a variant of
  its own. A surface that is the same in both themes is a scope in `globals.css` instead, beside `:root`
  and `.dark`, which renames the generic tokens (adr-20261222-storefront-look-plum): `.main-ground`, the
  main colour with light text (the header, the footer, the skin type's question), and `.top-bar`, the
  highlight with dark text. A block takes one with `bg-background text-foreground`, never `bg-primary`,
  which is light at night. A `dark:` class of a shadcn variant still wins there over a plain one, so a
  state that sets a background sets it for `dark:` too (`LanguageSwitcher`). What renders inline inside
  such a scope but must look like the page stands in the selector lists of `:root` and `.dark`.
- On `bg-shelf` and its shades (`bg-shelf/45`) text is `shelf-foreground` only, the one the save checks
  there: `muted-foreground`, `primary` and `destructive` fall below 4.5 : 1 on it in some palettes. On
  `bg-highlight` it is `highlight-foreground` only, in both themes: the pink stays the same at night. A
  block that puts a component on either renames `--foreground` and `--muted-foreground` inside itself,
  as `ConsultationBlock` does, and a shade not in `SHADES` (`src/lib/palette.ts`) is added there first
  (adr-20261213-site-colours-from-the-admin). On `bg-primary` the highlight tells nothing apart at
  night, when both are light: what is chosen stands on `.main-ground` (`SkinTypeRoutine`).
- `rounded-full` is a shape, not a radius value: a circle or a pill (the heart over a card's photo,
  the count on it) takes it; anything with corners takes the theme's steps.
- A toggle button — one that says whether something is on, like the favorites heart — keeps one
  name and tells its state with `aria-pressed`; a name that changed with it would be read twice
  («Прибрати з обраного, натиснуто»). A button repeated in a list carries its item's name
  («В обране: <product>»).

- `/canvas` shows a component several times, so the ids a component gives its elements come from
  `useId`, never from a literal: a repeated id sends a label's click and `aria-describedby` to
  another specimen. A state a component is given to start from (`initialState`, for `/canvas`) is
  shown, not answered: what a form does on an action's answer — focus its first invalid field,
  leave the page — runs only for a state the action returned, or `/canvas` scrolls to that
  specimen (task `cart-review-fixes`).
- The storefront's column is one token, `--container-page` in `globals.css`, taken as `max-w-page`;
  a page or a block takes that and no width of its own. It is 1440 px, the column of the Sisters store
  the developer took as the reference (task `page-width`). What is read or filled in stays narrower
  inside it, on its left edge: `max-w-prose` and the like for text, `max-w-xl` for a form, `max-w-5xl`
  for two forms side by side and for a cart's rows, whose price would otherwise sit too far from its
  name. A photo's `sizes` follows the widest cell it can get. Every column — the header's rows, the
  footer, each page — pads its content by `px-4 sm:px-6 lg:px-16`, 64 px from `lg` as the client's
  home mockup has at 1440, and a banner, a shelf, the showcase and the skin type block leave that padding by the same negative margins (task
  `home-ui-fixes`). Where a coloured block meets the header or the footer, which reach the window's
  edges, `bleed-<colour>` carries its ground there too (the skin type's question, the consultation).
- A product photo's frame is `aspect-photo` (`--aspect-photo`, the mockup's card, 316 × 340): the
  card's, the gallery's and `NoPhoto`'s. A photo stands in it whole, `object-contain` on `bg-photo`, the
  white the store's photos are on, the same in both themes and the one colour token `palette()` does not mix
  (adr-20261222-product-photos-without-a-mark).
- A component more than one page uses lives in `src/components/shared/<area>/`; one only one page
  uses, in that page's route folder (`/canvas` does not count). Either is a kebab-case file holding
  one component, `const Name = (…) => {…};` and `export default Name;`
  (adr-20261030-code-layout-nextjs-store).
- A shadcn component is added with `npx shadcn add <name>` — the CLI pinned in `devDependencies`,
  never `shadcn@latest` — formatted with `npm run format`, since the CLI writes its own style and
  the CI job `format` refuses it, and shown on `/canvas` in the same change. Variants and sizes nothing
  uses are deleted from it, not kept for later. A radius step it uses that the theme does not
  define (`rounded-4xl` in `Badge`) falls back to Tailwind's fixed default without an error, so the
  step is added to `@theme inline` in `globals.css` as shadcn's multiple of `--radius`.
- Raw colours live in four places. `src/app/[locale]/icon.svg`: a favicon cannot read CSS
  variables, so it repeats the light theme's `--primary` and `--primary-foreground` of `globals.css`,
  and changes with them — not with the owner's «Кольори сайту», which leave it plum. The Ukrainian flag in `PhoneField` and Google's mark in `OtherWays`: their colours are
  theirs, not the theme's, and stay the same in both themes. Outside the storefront,
  `src/app/(payload)/custom.scss` repeats `--primary` and `--primary-foreground` of both themes, as
  the admin never gets the tokens, and changes with them too. `src/lib/palette.ts` holds the store's
  four colours (`STORE_COLOURS`) and the error red, from which it mixes every colour token when the
  owner sets her own (adr-20261213-site-colours-from-the-admin); `tests/palette.test.ts` fails when
  `globals.css` and those mixes part ways, so a change of the store's default face changes both. A
  component still reads only the tokens: they carry the owner's colours as they carry the store's.
- On `/canvas` the names of components, variants and sizes are code identifiers and are not
  translated; every other string comes from the `Canvas` messages. Its sample photos are drawn
  SVGs in `public/samples/`, not files from the catalog: `/canvas` needs no database content.
  A component that reads the store's data shows it through one that only takes props
  (`Tiles` → `TileGrid`, `Listing` from a page), and `/canvas` shows that one with samples.
- Agents get shadcn's own skill, vendored twice — `.claude/skills/shadcn/` (Claude Code) and
  `.agents/skills/shadcn/` (Codex) — and recorded in `skills-lock.json`. Its commands were changed
  from `shadcn@latest` to the local `shadcn`; `npx skills update` brings `@latest` back, so repeat
  that change after it. ESLint ignores both directories; `tsc` still checks the skill's `.tsx`
  examples, so an update can break `typecheck`. The skill is shadcn's text, not this project's
  knowledge.

## Example

`Button` in `src/components/ui/button.tsx` takes `bg-primary text-primary-foreground` and
`rounded-lg` from the tokens, keeps only the variants and sizes the storefront uses (its smallest
is 36 px, for a thumb on a 360 px phone; only the header's buttons go to 32 px below `sm`, so four
of them keep one line at 360 px — adr-20261101-cart-and-checkout), and `LanguageSwitcher`
composes it with `asChild` around a plain `<a>` — another language is a full page load
(ARCHITECTURE) — instead of styling a link of its own.

## Rationale

The direction lives in one file (adr-20261222-storefront-look-plum), so a later change of face stays a
token edit and not a rewrite of every page — only as long as no component carries a raw value.
Payload's UI belongs to the admin and would drag its styles into the storefront.
