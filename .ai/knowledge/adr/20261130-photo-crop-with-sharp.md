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
  - src/lib/upload-names.ts
summary: Why the admin's crop runs on sharp in Payload's config, why every photo's file takes a random name, written by the server or uploaded in the browser (its cached address must change, and a taken name lost photos), and why photos lost the focal point
reviewed_at: 2026-12-22
---
# The admin crops a photo with sharp, a photo's file always takes a new name, and photos have no focal point

Refines adr-20261028-media-on-vercel-blob: its «No `sharp`» becomes `sharp` in Payload's config for
the admin's crop, still with no `imageSizes`, and a photo uploaded through the API no longer keeps its
plain file name. Refines adr-20261113-product-photos-marked-when-shown: `sharp` is no longer for the
mark only, and «the original in Blob is never rewritten» holds for the mark — the owner's crop
rewrites it. Task `photo-crop`, the developer's approval of 2026-11-30.

Since adr-20261222-product-photos-without-a-mark (2026-12-22) there is no marked photo: the address that
must change with the file is the file's own, which Blob and next/image cache just as well, so
every decision below stands, and the site itself needs `sharp` for the admin's crop and for cropping a
photo that came with no background (adr-20261221-product-cutouts-beside-photos).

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
- Refined 2026-12-21 (task `photo-name-clash`): a file the browser uploads gets a name of its own too,
  `serum.jpg` → `serum_3f2a9c1b.jpg`, before the server issues its key (`src/lib/upload-names.ts`, a
  wrapper of the adapter's route). Under a name that was taken, the adapter gave the browser the old
  file's key to write over (it compares names and leaves `_objectKey` out), and the save then renamed
  only the row: the new photo answered 404, and an old one a script had written showed the new
  picture. At least 16 photos on Production answered 404 on that date. The tail is joined with `_`:
  with a `-` an owner's `serum-cutout.png` would leave the «Фото» list, which hides `-cutout-`
  (adr-20261221-product-cutouts-beside-photos), and a `<slug>-white.jpg` or `<slug>-site.jpg` would pass
  for a file of `photo-white` or `brand-texts`, which go by the name alone. An upload the server
  writes back itself (every WebP, GIF and TIFF, and a crop made in the same save) gets no suffix of
  Blob's: it keeps the key the browser got, so the tail alone makes its name new. A fix of Payload's
  route therefore does not make the wrapper needless.
- `media` has `focalPoint: false`; the migration `20261130_112144_media_no_focal_point` drops
  `focal_x` and `focal_y`.

## Alternatives

- **Crop off** (`crop: false`) — the button stops lying, but the owner, who asked to crop, cannot.
- **A version in the marked photo's address** (`updatedAt`, a query) — the Blob file would still be
  overwritten in place under an address Blob caches with a year's `max-age`; a new name changes both.
- **The first free name for a browser's file** (`serum-1.jpg`) — nicer to read, but a freed name comes
  back: a photo replaced twice returns to its first address, where the old picture is cached for a year.
- **Patching the adapter, or no `clientUploads`** — a patch to carry over at every update; without
  browser uploads a file over 4.5 MB does not upload at all.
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
