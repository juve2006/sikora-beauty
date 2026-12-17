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
summary: Below lg the banner stacks its photo whole above the text and the slider's controls go under it, because a centred product photo otherwise sits under the title; refines the header-strip-and-banner ADR
reviewed_at: 2026-12-17
---
# Below lg a banner's photo stands whole above its text, and a slider's controls under the banner

Refines adr-20261112-header-strip-and-banner: from `lg` the banner is as that record has it, the photo
behind the text over a fade; below `lg` it is no longer.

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
- No field changes: the same photo serves both layouts.

## Alternatives

- **A second upload, «Фото для телефона»** — the owner would choose the crop, but every banner would
  need two photos, and it is a column and a migration on Production; the stacked photo shows the
  whole subject without one. Worth adding if a banner photo's subject is not in its middle.
- **A stronger fade on a phone** — keeps the text legible by hiding the photo, which is then no longer
  worth having.
- **Stacking only below `md`** — at 768 px the text still covered the photo's middle.

## Consequences

- On a phone and a tablet the banner is taller: at 390 px about 290 px of photo above the text.
- From 1024 px to about 1200 px a portrait product photo still sits partly under the title; that is
  the desktop layout as the mockup has it, untouched here.
