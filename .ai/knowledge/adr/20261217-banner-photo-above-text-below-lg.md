---
id: adr-20261217-banner-photo-above-text-below-lg
type: adr
status: accepted
date: 2026-12-17
domains:
  - storefront
paths:
  - src/components/shared/blocks/hero.tsx
  - src/components/shared/blocks/hero-slider.tsx
  - src/collections/page-blocks.ts
summary: Below lg the banner stacks its photo whole above the text and the slider's controls go under it; an untitled banner is the owner's finished picture, shown whole and linked, and any banner may have its own phone photo
reviewed_at: 2026-12-17
---
# Below lg a banner's photo stands whole above its text; an untitled banner is a finished picture, with a photo of its own for phones

Refines adr-20261112-header-strip-and-banner: from `lg` a titled banner is as that record has it, the
photo behind the text over a fade; below `lg` it is no longer. An untitled banner, the owner's finished
picture, differs at every width: it is the photo alone. It also refines
adr-20261113-product-photos-marked-when-shown on one point: a banner's photo is read from its upload
whole (`getImageProps` needs its width and height), not through `photos()`; it still carries no mark.

## Context

In December 2026 the client asked to adapt the banner to phones (task `hero-mobile`). The banner's photo
filled the banner behind the text with `object-cover`, which on a narrow screen keeps the photo's
middle — the product, with its own lettering — right under the title and the text: at 390 px the
bottle's «RETINOL TONER» read through «YOUR BEAUTY EDIT.», and at 768 px the three promises stood on the
bottle's small print. A product photo puts its subject in the middle; the desktop layout leaves that
middle free only because the text keeps to the left of a wide screen.

## Decision

- Below `lg` (1024 px) `Hero` stacks: the photo whole across the screen, `aspect-4/3` on a phone and
  `aspect-video` from `sm`, then the title, texts, button and promises on the banner's muted surface.
  The fade over the photo exists only from `lg`, where the photo is behind the text again.
- Below `lg` `HeroSlider`'s count and arrows stand under the banner, on the page's background, as they
  did on a phone; over the banner's text they would cover the promises, and the «previous» arrow, a
  muted button, would vanish on the muted surface.
- In a slider a banner fills the tallest slide's height (`h-full`), so a slide without a photo is no
  shorter box than the one with it.
- A banner may have **«Фото для телефона»** (`mobileImage`), optional: below `sm` (640 px) it takes the
  photo's place, through a `<picture>` source (`getImageProps`, since `next/image` has no art
  direction), and its box takes that photo's proportions, so it stands whole.
- A banner's **title is optional**; with neither title nor photo it is refused on save. Without a title
  the banner is the owner's finished picture, its text drawn in: the photo whole at its own
  proportions, no fade, text or promises over it, the whole banner linked to «Куди веде кнопка». As the
  page's first block it gives the page a visually hidden h1, the photo's alt text.

## Alternatives

- **The same photo on every screen** — the first version of this record. With Production's data
  copied locally it failed: the client makes banners as finished pictures, 2880 × 1152 with their
  text and a button drawn in, and a square 1080 × 1080 one for phones. Cropped to 4:3 on a phone the
  wide picture lost its text; under a title its own text clashed with the banner's.
- **A checkbox «Текст уже на фото»** keeping the title required, as a hidden heading — one more field
  to fill for text nobody sees; the photo's alt text, required already, serves as the heading.
- **A stronger fade on a phone** — keeps the text legible by hiding the photo, which is then no longer
  worth having.
- **Stacking only below `md`** — at 768 px the text still covered the photo's middle.

## Consequences

- On a phone and a tablet the banner is taller: at 390 px about 290 px of photo above the text.
- A migration on Production: the column `mobile_image_id` on the hero tables of pages and posts, and
  `pages_blocks_hero_locales.title` nullable. Its `down()` gives an untitled banner an empty title
  before restoring NOT NULL; the old code then shows that banner with an empty heading over the photo.
- In a slider that mixes the kinds the slide fills the tallest one's height; a picture shorter than a
  titled banner stands centred on the muted surface.
- From 1024 px to about 1200 px a portrait product photo still sits partly under the title; that is
  the desktop layout as the mockup has it, untouched here.
