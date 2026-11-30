---
id: adr-20261130-photo-crop-with-sharp
type: adr
status: accepted
date: 2026-11-30
domains:
  - catalog
paths:
  - src/payload.config.ts
  - src/collections/media.ts
summary: Why the admin's crop runs on sharp in Payload's config, why every file the server writes to Blob takes a random suffix (a crop's marked address must change), and why photos lost the focal point
reviewed_at: 2026-11-30
---
# The admin crops a photo with sharp, a file the server writes takes a new name, and photos have no focal point

Refines adr-20261028-media-on-vercel-blob: its «No `sharp`» becomes `sharp` in Payload's config for
the admin's crop, still with no `imageSizes`, and a photo uploaded through the API no longer keeps its
plain file name. Refines adr-20261113-product-photos-marked-when-shown: `sharp` is no longer for the
mark only, and «the original in Blob is never rewritten» holds for the mark — the owner's crop
rewrites it. Task `photo-crop`, the developer's approval of 2026-11-30.

## Context

- The crop in Payload's photo edit drawer did nothing: Payload crops only with `sharp` in
  `buildConfig` (`payload/dist/uploads/generateFileData.js`), and the config had none. «Застосувати
  зміни» still made the server fetch the file from Blob and put it back unchanged.
- A cropped file in Blob keeps its name (Payload sets `overwriteExistingFiles` for a remote file), and
  the Blob adapter writes with `allowOverwrite: true` and no random suffix. A product's marked photo is
  `/api/photo/v2/<id>/<filename>`, cached `immutable` for a year: under the same name the storefront
  and next/image would show the uncropped photo for a year.
- The focal point was stored (`focal_x`, `focal_y`) and read by nothing, and a change of it made the
  server re-upload the file.
- `sharp` was already loaded with `payload.config.ts`, by `src/lib/watermark.ts`.

## Decision

- `sharp` goes to `buildConfig`, with no `imageSizes`, `resizeOptions` or `formatOptions`. Payload
  then leaves a JPEG or PNG upload as it came unless it is cropped, but runs every WebP, GIF and TIFF
  upload through `sharp` — it picks them by mime type (`isAnimatedImage`), animated or not — and
  keeps the result instead of the original: WebP at sharp's default q80, no metadata, turned by its
  EXIF. The developer accepted it at the repeated gate of 2026-11-30: cosmetika's photos are WebP, so
  each imported one is re-encoded once, and the storefront re-encodes every photo twice anyway (the
  mark at WebP q92, next/image after it).
- The Blob adapter takes `addRandomSuffix: true`: a file the server writes — a crop, an import — gets a
  new name, the cloud-storage plugin deletes the old file, and the marked photo's address changes with
  it. A file the browser uploads (`clientUploads`) keeps the key the server issues for it.
- `media` has `focalPoint: false`; the migration `20261130_112144_media_no_focal_point` drops
  `focal_x` and `focal_y`.

## Alternatives

- **Crop off** (`crop: false`) — the button stops lying, but the owner, who asked to crop, cannot.
- **A version in the marked photo's address** (`updatedAt`, a query) — the Blob file would still be
  overwritten in place under an address Blob caches with a year's `max-age`; a new name changes both.
- **Keep the focal point** — no migration, but a control that does nothing and re-uploads the file.

## Consequences

- Between the migration and the new deployment going live, the old Production deployment still asks
  for `focal_x` and `focal_y`, and its photo queries fail for those minutes; accepted before the
  launch, behind the site password. Every other branch's Preview, on Production's database, fails on
  photos the same way until it takes `master`.
- An imported photo's name carries two suffixes, the import's and Blob's.
- A WebP, GIF or TIFF in the library is no longer the file that was uploaded, and loses its metadata;
  one of its fine details may soften. The clean original Merchant Center will read is that copy.
- Undone by a revert, except the columns: a new migration adds them back, empty. A cropped photo
  stays cropped.
