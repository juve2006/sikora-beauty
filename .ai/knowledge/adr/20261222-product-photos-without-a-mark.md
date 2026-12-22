---
id: adr-20261222-product-photos-without-a-mark
type: adr
status: accepted
date: 2026-12-22
domains:
  - catalog
  - storefront
paths:
  - src/lib/product-page.ts
  - src/components/shared/product/product-card.tsx
  - src/components/shared/product/no-photo.tsx
  - "src/app/*/(shop)/product/*/product-gallery.tsx"
  - src/components/shared/blocks/product-pack.tsx
  - src/components/shared/search/search-suggestions.tsx
  - "src/app/*/(shop)/cart/cart-line.tsx"
  - "src/app/*/globals.css"
supersedes: adr-20261114-mark-in-cosmetikas-place
summary: Product photos are shown from their files with no mark, whole on white in the card's frame; replaces the endpoint that laid the mark, covered cosmetika's and filled the frame
reviewed_at: 2026-12-22
---
# A product photo is shown as its file is: no mark, whole, on white

Replaces adr-20261113-product-photos-marked-when-shown and adr-20261114-mark-in-cosmetikas-place.
Task `photo-mark-off`, the developer's decision of 2026-12-21 for the new look and their approval of
2026-12-22.

## Context

The storefront showed a product's photo only through `GET /api/photo/v2/<id>/<file>`, which did three
things: laid ROSYNA SKIN over it, as the client asked on 2026-11-12 against copying; covered
cosmetika.com.ua's mark where a photo carried one; and copied the photo's edge outwards to the card's
frame, 316 : 340. The new look has no mark on photos: the shelves already show cut-outs without one.

The other two went with it, so what they still did was counted on a copy of the store's data
(2026-12-22), 480 gallery photos, drafts included: 417 are `photo-white`'s, already in the frame, with
nothing to cover; 62, all on the storefront, 26 of them a product's first, have another shape; one, the
draft `probnyky-dr-spiller`, carries cosmetika's mark. On photos that are scenes the copied edge
showed as streaks.

## Decision

- **A product's photo is its file's own address**, by `photos()` (`src/lib/product-page.ts`), as a text
  block's is: the cards, the gallery, the shelf's white tile, the cart, the search's suggestions, og:image and
  the JSON-LD. The endpoint, its way past the site password and the admin's «Знак на фото» are gone.
- **A photo stands whole in the frame, on white, in both themes**: `object-contain` on `bg-photo`
  (`--color-photo` in `globals.css`, not a colour the owner picks). A photo on white shows no edge; a scene
  of another shape has white at its sides.
- **`photo-white` keeps the place it gives a product**, though no mark stands under it: a new photo must
  match the 417.

## Alternatives

- **`object-cover`** — of a photo narrower than the frame it cuts the top and the foot: Lipss's pencils
  lose their caps, and a picture with words loses some.
- **The endpoint kept for the frame alone** — an address past the password and a second encoding of every
  photo for 62 of them, with the streaks.
- **The 62 remade on white** — they are meant to be scenes, and it is a write on Production.
- **Light photos whole, dark ones cut** — needs the pixels read or a field in the admin.

## Consequences

- The photos can be copied without a mark.
- Whoever publishes a product with cosmetika's mark on its photo shows that mark: `probnyky-dr-spiller`
  stays a draft until the owner gives it another photo. A photo the import brings carries it too, until
  `photo-white` remakes it.
- A photo has a new address on the storefront, so next/image makes it once more, counted against Vercel
  Hobby's image limit.
- `media` stays closed in REST and GraphQL (adr-20261114-media-api-staff-only), now for the drafts' photos.
- Undone by a revert: nothing was written to Blob or the database.
