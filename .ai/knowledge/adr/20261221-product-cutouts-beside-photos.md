---
id: adr-20261221-product-cutouts-beside-photos
type: adr
status: accepted
date: 2026-12-21
domains:
  - catalog
paths:
  - src/collections/media.ts
  - src/db/photo-cutouts.ts
  - src/db/photo-files.ts
  - src/lib/photo-cutout.ts
  - src/lib/shelf.ts
  - "src/components/shared/blocks/product-*.tsx"
  - src/lib/actions/product.actions.ts
  - src/db/photo-cutouts.swift
summary: "Why a product's photo has a cut-out beside it in `media.cutout`, made by a developer's script, and why the list of «Фото» hides them and a crop clears them; how it is cut: adr-20261222-cut-outs-by-the-macs-vision"
reviewed_at: 2026-12-22
---
# A product's cut-out is a second photo linked from the first, made by a developer's script

Builds on adr-20261212-photos-on-white: every product photo it remade is on pure white, which is why
the script began without a model. Task `photo-cutouts`, for the coloured shelves of the new home page;
the developer's approval of 2026-12-21. How a product is told from its background was replaced a day
later by adr-20261222-cut-outs-by-the-macs-vision; the rest holds.

## Context

- On the approved home page products stand on lavender shelves. A photo on white is a white rectangle
  there, and CSS cannot take the white off: `mix-blend-mode: multiply` tints a white pack with the shelf.
- 298 products have 480 photos, 417 of them made by `photo-white`, 1580 × 1700 on #ffffff. 34 are not on
  white: scenes and swatches of Lipss, a set, samples.
- Most packs are white. Their edge is a few tones off the paper, and in places exactly the paper.
- A save of a product makes a version of it, and the client's condition is that no product, text or
  gallery is lost.

## Decision

- **`media.cutout`** («Фото без фону»), an optional upload relation from a photo to its cut-out in the
  same collection. Galleries, photos and products are not written, so no product gets a version. The
  owner may put a file of their own there.
- **A photo whose file changes loses its cut-out** (`dropStaleCutout`), unless the same save brings
  another. The save's own file tells, not the name: Payload keeps the name on a crop.
- **The list and the picker of «Фото» leave the cut-outs out** (`admin.baseFilter`): one picked for a
  gallery would lose the store's look. It is seen in its photo's card. The script's are known by the
  `-cutout-` in their names, so one parted from its photo stays hidden too; the owner's own, by the photo
  that has them. A photo of a gallery put there by mistake is hidden until the field is cleared. «Select
  all» in the list ignores the filter: a deletion of all photos takes the hidden cut-outs too.
- **`npm run photo-cutouts`** (`src/db/photo-cutouts.ts`), on the developer's machine: `list` cuts and lays
  out sheets on the shelf's lavender and on a dark ground, `write` stores what the developer has looked
  through, `undo` deletes the cut-outs it made, by their exact names; a file uploaded in the browser is
  the owner's whatever its name, and only such a file has an `_objectKey`. `list` takes the galleries the storefront
  shows and those of the latest versions, drafts and edits not published yet. `cutouts.csv` holds the
  developer's two marks, `skip` and a photo's own `threshold`, which the next `list` keeps while the
  photo's file is the same.
- **How it cuts** (`src/lib/photo-cutout.ts`), since 2026-12-22 only where the Mac's Vision sees no
  product or the photo has a `threshold` (adr-20261222-cut-outs-by-the-macs-vision): a flood from the
  frame through what is as white as the paper; a lower threshold only while it clearly shortens the
  outline and takes nothing off above the foot. Then the shadow goes, and bays the flood bit into a
  white edge are filled, piece by piece. Either way the edge
  takes its colour from inside the product.
- **An unclean cut-out is not written**: that product stands on a white tile until it has a better photo.

## Alternatives

- **The model of `photo-white`** (BiRefNet_lite): about 565 MB to fetch and an hour to run, and on white
  it lost white parts of packs. What the flood could not cut went to the Mac's Vision instead.
- **A collection of its own for cut-outs**: cleaner lists, for one more table, its access and storage, to
  hold one relation.
- **A field on the product**: every write makes a version of the product, and the pair would not follow
  a photo from one place in the gallery to another.
- **A paid service**: money per photo, and the photos on somebody else's server.

## Consequences

- A photo added later has no cut-out until the script runs again. The storefront must do without one.
- A white pack whose edge is exactly the paper's white can come out uneven; only the sheet shows it, so
  nothing goes to Production before the developer has looked.
- A cut-out whose photo is cropped, replaced or deleted stays in Media, out of the list, until `undo`.
- `photos()` does not give a cut-out out. Since task `product-shelf`
  (2026-12-22) `getShelfProducts` (`src/lib/actions/product.actions.ts`) does, for the products standing on a
  shelf, in the showcase or in a skin type's routine (task `skin-type-block`) and for no other list; a pack's size there follows the cut-out's own width and
  height, so an owner's own file is cropped tight to the product (the field's hint says so).
- Payload re-encodes the WebP once, at q80 (adr-20261130-photo-crop-with-sharp); its transparency stays.
- Undone by `undo`, then the code's revert, and once that is deployed the migration's `down`, run from the
  commit before the revert, which still has the migration: only the cut-outs are lost. With the column
  gone first, the deployed code could not read any photo. The empty column harms nothing and may stay.
- `write` and `undo` refuse a local database with Production's Blob token: a copy of Production's
  database names the files Production serves.
