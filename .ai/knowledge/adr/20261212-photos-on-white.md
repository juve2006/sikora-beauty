---
id: adr-20261212-photos-on-white
type: adr
status: accepted
date: 2026-12-12
domains:
  - catalog
paths:
  - src/db/photo-white.ts
  - src/lib/photo-white.ts
  - src/db/photo-files.ts
summary: Why every product photo is remade on white without the podium by a developer script (model plus the podium's backdrop), published on live products after a before/after sheet, and why its runtime is not a project dependency
reviewed_at: 2026-12-22
---
# Every product photo is remade on white, without the podium, by a developer's script that cuts the product out with a model and the podium's backdrop

Refines adr-20261212-brand-site-content: its exception — a developer's script publishes on a product
already on the storefront — also covers `photo-white`'s photos, after the developer has looked
through its before/after sheet; and the alternative it rejected, the plinth taken off cosmetika's
Dr.Spiller photos by an image model, is taken (the developer's answer at this task's gate: three
photos back where there were three). Refines adr-20261113-product-photos-marked-when-shown: a product's
photo is replaced by a new file; the old one stays in Media and the product's versions. Replaces the
design of 2026-11-30 for the task (a button in the owner's browser) for the photos the store has.
Since adr-20261222-product-photos-without-a-mark (2026-12-22) the storefront lays no mark: the sheets show
photos without one, and the product's place in the frame stays, so that new photos match the old.
Task `photo-background`, the client's requirement of 2026-12-11 («Всі фото товарів однакові з
логотипом без підставки») and the developer's approvals of 2026-12-12.

## Context

- The photos imported from cosmetika.com.ua stand on a podium, 1414 × 2000; those of the brands'
  sites, on white in any size. The mark (adr-20261114-mark-in-cosmetikas-place) is 46.1% of the
  photo's width, so on a tall photo, extended to the card's frame, it comes out smaller than on a
  square one: the cards did not look alike.
- A segmentation model alone (BiRefNet_lite, MIT) keeps the podium with the product (spike 1).
- cosmetika shot on two backdrops, each the same picture pixel for pixel on every photo of it:
  Braderm and Instytutum (42 photos) and Dr.Spiller (239) — spike 2.
- brand-site-descriptions left 72 Dr.Spiller products one photo, totispharma's, where they had
  three; the client wants three back.
- The model's runtime, `@huggingface/transformers` 4.3.2 (Apache-2.0) with `onnxruntime-node`, is
  about 450 MB unpacked, and the model 115 MB.

## Decision

- `npm run photo-white` (`src/db/photo-white.ts`, `payload run`, on the developer's machine):
  `list` cuts every product photo out and writes `photos.csv` and before/after sheets, with the mark,
  to `.ai/runtime/photo-white/`, nothing to the database; `write` puts the new photos on the
  products, `restore` gives each the gallery it had before the first `write` (`restore.csv`). `list`
  reads the photos' public Blob addresses from the `media` table, which Payload hides behind its own
  `/api/media/file/…` while the Blob adapter is off, so it needs only the database's address; `write`
  needs the Blob token too (`photosReachBlob`).
- A photo of cosmetika's size, 1414 × 2000, is on a podium (every one in the store is). Its backdrop
  is the one whose known floor pixels it matches on 60% or more (`agreement`): on Production's 197 such
  photos one of the kind agreed on 84% or more, one of the other kind on a quarter at most, while the
  mean colour of three wall and floor patches, which picks the photos a backdrop is made from
  (`PODIUMS`), missed eight whose product covered the wall or whose wall was lit apart. The product is
  the model's mask, and below the podium's back edge only what differs from the backdrop by more than
  16, is not a shadow on it (the backdrop's hue, 45–97% of its light), survives an opening of radius 2,
  lies within the product's columns at the edge, and joins the product above the edge. The backdrop is
  made once from all the store's photos of it: per pixel the colour most of them share. Holes the
  product closes are filled. A podium photo that agrees with neither backdrop (one with cosmetika's
  name on the podium) is not remade.
- A photo already on white (95% of a band along its edges lighter than 240) needs no model
  (`onWhite`): its paper is scaled to pure white and the photo is cropped as it is, the product being
  what differs from the paper by more than 12. The model lost the white parts of white products on
  white (a sheet mask's sachets, a gift bag) on the first sheets. When what differs reaches the frame
  (a grey shadow or gradient), the model cuts the photo instead. Any other photo (a dark or grey
  studio shot) is the model's mask alone.
- Of what is found, only the product stays (`withoutStrays`). Pieces within 1.5% of the photo of each
  other are one (the letters and edges of a white product on white); the product is the piece of the
  largest box, with what stands on the same ground and what is above it about its middle and no
  wider (a cap). A seller's sticker beside a product's top, a mark a photo already carried under the
  product and a ribbon in the air go; a sticker lying on the product cannot be told from it and
  stays. Where three things or more would go, the photo is a composition (an infographic's labels, a
  brand's lettering) and stays whole. The model's masks are kept in `masks/`, so changing a rule
  recuts the catalog in minutes once `out/` is deleted.
- The new photo is 1580 × 1700, the card's 316 : 340, white, no shadow: the product fitted to 62% of
  the width and 64% of the height, its foot at 81%, never enlarged more than twice; JPEG q90, which
  Payload keeps as it is (a WebP it would re-encode, adr-20261130-photo-crop-with-sharp). The mark
  then lands under every product at the same size; `watermark.ts` does not change.
- A photo is remade in its place in the gallery. A Dr.Spiller product brand-site-descriptions left
  with totispharma's photo alone gets totispharma's first, then its last gallery before the
  replacement but the first photo, all remade (`galleryWithSitePhoto`).
- A cut-out the script does not trust — nothing found, over 85% of the frame, touching the top or a
  side — and a photo of a podium without a backdrop are not written and are named on the sheet; the
  developer may mark any other photo `skip` in `photos.csv`. A photo it did not remake stays only if
  it is in the gallery now. The sheet shows every photo of every product: a live product is
  published with all of them.
- `write` touches a product only while its gallery is the one `list` saw (`photos.csv` keeps it): one
  written already, or changed by someone since, is passed over until `list` runs again; so is one whose
  photo was cropped since: the remade copies are kept by the photo's id and its file's size and name.
- New files are `<slug>-white-<random>.jpg`; a product's are deleted again if its write fails. A
  product on the storefront is published with them unless its latest draft holds someone's edit
  (`unpublishedEdits`, shared with `brand-texts`): then the photos join that draft, for the person who
  publishes it, where `brand-texts photos` passes such a product over. The rest get a draft.
  `photosReachBlob` applies.
- `restore.csv` keeps each write's and restore's gallery before and after; `restore` puts the first
  back only where the product still holds the last and every step began from the one before, and names
  the rest. A
  write whose gallery is placed stays even if its line in `restore.csv` fails; the script prints the
  line to add.
- The runtime and the model are installed in `.ai/runtime/photo-white/`, not in `package.json`, and
  the runtime's own `sharp` is removed so the project's is the only libvips in the process; the script
  refuses to run beside a second one. Its `node_modules` and `models` can go once the catalog is done;
  `restore.csv` stays while a rollback may be wanted.

## Alternatives

- **The owner's button in the admin, one photo at a time** (2026-11-30) — hours of clicks for the
  whole catalog; a button for the photos the owner adds later is a task of its own.
- **Photoroom or another paid service** — money per photo and the photos on somebody else's server.
- **The model alone** — keeps the podium (spike 1).
- **A studio grey backdrop** — the client chose white (her example of 2026-12-11).
- **The mark measured from the card's frame** (`watermark.ts`) — not needed once every photo is the
  frame's shape; the photos the script skips keep today's mark.
- **The runtime as a devDependency** — every CI job and Vercel build would unpack 450 MB for a script
  one person runs a few times.

## Consequences

- One run remakes the catalog; a product added later is remade by running the script again — it
  passes over photos already on white (`<slug>-white-` at the start of the name).
- A photo outside the two backdrops and not on white is cut by the model alone, and the sheet is the
  only check that its podium went; the developer looks through every sheet before `write`.
- A small photo stays smaller in the frame than the rest, by the two-fold cap.
- The storefront shows the new photos after a deploy or one publish in the admin (the scripts pass
  `disableRevalidate`).
- The runtime is pinned only at its top package, its own lockfile stays on the developer's machine,
  `npm audit` never sees it, and the model is the `main` revision on Hugging Face; yet it runs in the
  process that holds Production's database address and Blob token. Accepted for a few runs by the
  developer; a task that makes it the owner's tool pins all of it first.
- Undone by `restore`, or a product's «Версії»; the new and the old files both stay in Media.
