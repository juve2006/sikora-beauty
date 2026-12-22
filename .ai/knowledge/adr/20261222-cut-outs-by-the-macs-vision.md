---
id: adr-20261222-cut-outs-by-the-macs-vision
type: adr
status: accepted
date: 2026-12-22
domains:
  - catalog
paths:
  - src/db/photo-cutouts.ts
  - src/db/photo-cutouts.swift
  - src/lib/photo-cutout.ts
summary: Why a product is cut out of its photo by its shape, with the Vision built into macOS, when the white of the photo still decides, and why the script's list runs on a Mac alone
reviewed_at: 2026-12-22
---
# A product is cut out by its shape, with the Mac's own Vision, and by its white only where Vision sees none or the developer says so

Refines adr-20261221-product-cutouts-beside-photos: the field, the hiding, `write` and `undo` stay as
they are there; this replaces how a product is told from its background. Task `cutouts-by-mac`, the
developer's approval of 2026-12-22.

## Context

- The script went by the ground: a flood from the frame through what is as white as the paper. Most
  packs are white, and on the sheets it left white patches of shadow and bit into edges. The developer
  turned those cut-outs down.
- macOS has had a detector of a picture's subject since 14: `VNGenerateForegroundInstanceMaskRequest`.
  It costs nothing, needs no download, and no photo leaves the machine. The 287 cut-outs on Production
  were made with it by hand-run drafts, all but three.
- Vision draws the shape small and in steps, sees the shadow under a pack as a strip of the pack, and
  makes holes in mirror lids. In 2 of 295 photos it saw nothing.

## Decision

- **`list` asks Vision for the product's shape** (`src/db/photo-cutouts.swift`, run by `swift`, a picture
  in and a grey picture out) and `productMask` (`src/lib/photo-cutout.ts`) makes the mask of it: enlarged
  to the photo, smoothed, less the grey beside the foot, by the rule the flood already had.
- **The flood through the white stays** for a photo in which Vision sees nothing and for one the
  developer gave a `threshold`: that mark now also means «not by the shape», and no other mark chooses
  the way.
- **A failed Vision is a failure**, never a reason for the flood: its cut-out would pass for the
  shape's on the sheet. `list` tries Vision on an empty picture first and stops, in words, where there is
  none: not a Mac, macOS before 14, no Swift. `write` and `undo` run anywhere.
- **Vision never sees a photo enlarged**: only then are the photo and the shape brought to 1700 pixels.
  Enlarged first, it takes the floor for product.
- **A gallery's first photo is cut out on any ground**; the later ones only on white, as those that are
  not are scenes and swatches, and a shelf shows the first alone. Off white nothing is dropped beside the
  foot: the grey there may be the product's own.

## Alternatives

- **The flood, tuned further**: nothing tells a white pack from white paper by colour.
- **The model of `photo-white`** (BiRefNet_lite): about 565 MB to fetch, slower, and it lost white parts
  of packs on white.
- **Cutting on the server at upload**: Vision is not there, and nobody would look before it shows. A photo
  that already has no background needs neither, and the server crops it itself
  (adr-20261221-product-cutouts-beside-photos).
- **Lists of photos for each correction**, as the drafts had: a photo added later is on no list.

## Consequences

- Only a developer with a Mac can cut a product out of its background; from another machine the owner may
  still upload a photo with none, or a file of their own into «Фото без фону».
- Apple may change the detector with macOS, so a new run may differ from the cut-outs there are. Those
  stay: `list` passes over a photo that has one.
- Holes in a mirror lid are the developer's to see on the sheet and to mark with a `threshold`.
- The script's cut-outs were compared with the 287 the developer had accepted: each covers at least 97%
  of the same area, four of them with a `threshold`.
