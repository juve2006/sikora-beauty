---
id: adr-20261217-a-pages-banners-are-one-slider
type: adr
status: accepted
date: 2026-12-17
domains:
  - storefront
paths:
  - src/lib/blocks.ts
  - src/components/shared/blocks/page-blocks.tsx
  - src/collections/page-blocks.ts
summary: Every hero block of a page is a slide of one slider standing where the first banner stands, because the admin appends a new banner at the page's foot; refines the header-strip-and-banner ADR
reviewed_at: 2026-12-17
---
# A page's banners are one slider, at the place of its first banner, wherever the others stand

Refines adr-20261112-header-strip-and-banner: its slider stays as it is; what changes is which banners
it gathers — every `hero` block of the page, no longer only the ones in a row.

## Context

In December 2026 the client tried to add a second top banner on the home page and got a banner of its
own at the foot of the page instead of a second slide (task `hero-banners-slider`). Payload's
«Додати Block» always appends the new block after the last one, so the second banner landed after
«Консультація»; `groupBanners` gathered only consecutive `hero` blocks, and a banner with other
blocks between showed as a single banner where it stood. Moving it up meant dragging it past five
blocks, which nobody in the admin knew to do; the field's hint («Кілька банерів поспіль стають
слайдером») said so, and it did not help.

## Decision

- `groupBanners` (`src/lib/blocks.ts`) puts every `hero` block of a page into one list, at the place of
  the page's first `hero`; the slides follow the blocks' order. `PageBlocks` renders that list as it
  did: a `HeroSlider` for two or more, one `Hero` for one.
- The photo field's hint says it in the admin: «Усі банери сторінки — один слайдер на місці першого,
  слайди в порядку блоків».

## Alternatives

- **Keep «in a row» and explain dragging in the hint** — the hint already said «поспіль», and the
  client still failed; the page's foot is where every new block goes.
- **A «Банери» array field on the page, apart from the blocks** — a data-shape change and a migration
  on Production for the same result, and the banners would leave the page's block order for good.
- **A banner in the middle of a page as its own banner** — no page asks for one; a section with a photo
  further down a page is a `text` block, which has a photo field.

## Consequences

- A page cannot have two separate banners: a second `hero` is always a slide of the first one's slider.
- Where the first banner stands decides where the slider stands; the other banners' places only set
  their order among the slides.
