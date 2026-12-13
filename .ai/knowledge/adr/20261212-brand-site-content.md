---
id: adr-20261212-brand-site-content
type: adr
status: accepted
date: 2026-12-12
domains:
  - catalog
  - admin
paths:
  - src/db/brand-texts.ts
  - src/db/brand-products.ts
  - src/db/brand-pages.ts
  - src/lib/brand-sites.ts
  - src/lib/ai-draft-call.ts
summary: Why brand texts, Dr.Spiller photos and new products of six brands come from the brands' sites through developer scripts, why live products are published at once (an exception to review-before-publish), why totispharma is read only in the developer's own Chrome, and why INCI is copied only from a labelled section
reviewed_at: 2026-12-13
---
# Brands' own sites reach the catalog through developer scripts: texts and photos of the products we have, new products as drafts; totispharma is read only in the developer's own Chrome, and INCI comes only from a labelled section

Refines adr-20261030-ai-drafts-and-review: the same prompt and schema draft the texts, but the
material is the brand's page, read by a script rather than pasted, for the whole catalog at once; the
SDK call it placed in the endpoint now sits in `src/lib/ai-draft-call.ts`, and on a product already
on the storefront «Перевірено» is set by the script, not by a person. Makes one exception to adr-20261028-reviewed-ai-content-drafts and RULES.md's «an AI draft never
publishes by itself»: these scripts publish their texts and photos on a product already on the
storefront. Every new product and every product not on sale yet still waits for a person to mark
«Перевірено». Task `brand-site-descriptions`, its discovery and the developer's decisions of
2026-12-11 and 2026-12-12 (the second confirming the exception after architecture review F8).

Refined by adr-20261212-photos-on-white (2026-12-12): the exception covers `photo-white`'s photos
too, and the alternative this decision rejected — taking the plinth off cosmetika's Dr.Spiller photos
with an image model — is taken: they come back as the 2nd and later photos of the 72 products this
task left one, remade on white with totispharma's, which stays first.

## Context

The client asked (2026-12-11) for product descriptions taken from each brand's official site, and
(2026-12-12) for the products of six brands the store did not have yet — Me line, Glymed+,
Innoaesthetics, Dermafirm, Lipss, Mediceuticals — taken from the sites she named. Braderm has no site
and she corrected it by hand. The catalog was filled from cosmetika.com.ua, whose Dr.Spiller photos
stand on a plinth the client does not want. «Заповнити з AI» drafts one product from material a
person pastes.

The brands' sites are five:
- totispharma.com, the distributor of Dr.Spiller, Me line, Glymed+ and Innoaesthetics;
- dermafirm.com.ua and mediceuticals.com.ua;
- instytutum.ua;
- lipss.care.

totispharma sits behind Cloudflare's managed challenge, which an automated Chrome
(`navigator.webdriver`) never passes; its original photos (`/addition-uploads/…`) download without
it. The two Horoshop sites pass a headless Chrome after a JavaScript cookie check. Lipss is a Shopify
shop with a public `products.json`.

## Decision

- **Developer's scripts, not an admin button.** Each runs in steps a person reads between, and keeps
  its files in `.ai/runtime/` (gitignored).
  - `npm run brand-texts` (`src/db/brand-texts.ts`) changes products we already have:
    - `match` pairs them with the site's pages into a CSV the developer corrects;
    - `read` keeps each page's text;
    - `apply` drafts the texts;
    - `photos` replaces Dr.Spiller's photos.
  - `npm run brand-products` (`src/db/brand-products.ts`) brings the products we do not have:
    - `find` reads the pages;
    - `list` writes a CSV the developer corrects: category, what is not cosmetics, sets;
    - `create` makes each product.
  - Nothing is written without the word `write`.
- **How each site is read.** `brandSites` (`src/lib/brand-sites.ts`) names each site's way:
  - every site but totispharma in Playwright's Chrome, one page every 2 s per host: `brand-texts`
    finds the product pages in each site's sitemap, Lipss's included, and reads them there;
  - for new products, Lipss's `products.json` (`brand-products`), plus each product's page for its
    text;
  - totispharma only in the developer's own Chrome, where the developer passes the check. A script
    the command writes (`src/db/brand-pages.ts`), run in a tab of the site, fetches the pages and
    hands them over as one file that the next command takes.

  No stealth, no faked `navigator.webdriver`, no challenge solved by a script. This is not
  adr-20261103-import-from-public-pages' refused «getting past the 403 by looking like a browser»:
  a person passes the check in their own browser and the script runs in that page, nothing poses as
  a person. totispharma's original photos are public files its pages link to, served without the
  check.
- **Nobody retypes a page.** A page's text reaches the cache by the browser, never through a model or
  a person's typing, so whatever INCI it holds stays copied.
- **INCI only from a labelled section.** `inciFrom` takes a list only under «Склад», «Компоненти»,
  «Ingredients» or «INCI», and only when it reads as INCI names.
- **Texts of products we have: replaced; published at once where the product is on the storefront.**
  - `apply write` writes the new texts, actives (keeping the `id` of a row with the same Ukrainian
    name) and INCI.
  - A product shoppers already see gets them published, marked «Перевірено». This was the
    developer's decision of 2026-12-11, an exception to adr-20261028 for these products.
  - It is skipped when its latest draft holds someone's unpublished edit, in any field or language
    (`otherEdits`), or when the script wrote its text before and someone has changed it since.
  - The words of a medical claim (`src/lib/claims.ts`) in the new texts are printed before `write`:
    on this path they are the only check before shoppers see the text.
  - A product not published yet gets a draft «Чернетка AI».
- **New products: drafts only.**
  - `create write` makes each one a draft «Чернетка AI» with the page's name, a category and «набір»
    from the developer's CSV, the volume, one photo, texts drafted from the page, and INCI from a
    labelled section.
  - The price is the site's regular one, never a sale price. totispharma shows none (its hidden
    structured-data price is not taken), so its products come without one.
  - A slug the store already has is skipped.
  - On totispharma each volume up to 250 ml is its own product with its own photo. The 473 and
    500 ml salon sizes are left out (the developer, 2026-12-12).
- **Photos.**
  - A new product's photo is the site's first one on white (its corners light), else the first one,
    logged for photo-background.
  - totispharma's photo is the original PNG behind its imgproxy address, laid on white.
  - `photos write` replaces a Dr.Spiller product's photos with totispharma's photo of the product's
    own volume. A product with no volume gets the smallest: every Dr.Spiller product that has one
    sells the smallest, the home size. It is published or drafted by the same rule as the texts.
  - Instytutum's photos stand on a blue gradient and are left to photo-background.
- **Where the AI call sits.** The SDK call moved from the endpoint to `src/lib/ai-draft-call.ts`,
  shared by the endpoint and the scripts; the endpoint's behaviour is unchanged.

## Alternatives

- **An admin button «Взяти з сайту бренду».** The server would fetch any URL (server-side request
  forgery to guard), and totispharma refuses a server anyway.
- **Stealth automation past Cloudflare.** It evades the site's bot protection; refused.
- **The agent reads totispharma and writes the text into the cache.** A model retyping a page can
  change an INCI name unseen (review finding F1).
- **Fill only empty fields, as the button does.** The client asked for the brands' texts; the
  versions keep what was there.
- **Everything as a draft until reviewed** (the design approved at the gate). The published texts
  would stay old until the cosmetologist reviewed every product; the developer chose to publish what
  shoppers already see.
- **New products published at once, like the texts.** A product nobody in the shop has seen, at a
  price the owner has not set, would go on sale.
- **Every volume of a totispharma page.** The salon litres are not what the store sells.
- **Taking the plinth off Dr.Spiller's cosmetika.com.ua photos with an image model** (task
  photo-background). The brand's own photo is the product as sold, with nothing generated; that task
  keeps what has no such photo.

## Consequences

- AI-written texts reached shoppers unread by a person where the product was on the storefront, under
  «Перевірено»: the mark says a person decided, not that each text was read. The first run published
  24 such products (Dr.Spiller).
- 165 new products wait for the cosmetologist as drafts, 60 of them (totispharma) without a price.
  Dermafirm's photos carry the distributor's hologram sticker, and seven of Lipss's are not on white.
- The storefront shows what a script published only after the next publish in the admin or a
  redeploy: the scripts run outside Next and cannot revalidate (`src/collections/revalidate.ts`).
- Until a draft is published, the owner's price changes go into it too
  (adr-20261029-catalog-import).
- Without `ANTHROPIC_API_KEY` the scripts draft nothing. Drafts placed in their cache by other means
  pass the same schema and are written as they are: «Чернетка AI», or published under «Перевірено»
  on a product already on the storefront. The first runs had no key: Claude subagents in the
  developer's session wrote the drafts from the saved page text, so the 24 texts published then
  were written that way.
- A run against Production needs the database address and, for photos, `BLOB_READ_WRITE_TOKEN`:
  without the token Payload would store the file on the developer's disk, so the scripts refuse
  `write` against any database but a local one.
- The scripts written for a browser tab are template literals that only a browser runs; a test parses
  each one, since ESLint ignores `.ai/runtime/`.
- A site that changes its sitemap or page layout needs `brand-sites.ts` or `brand-pages.ts` changed.
  The scripts say which pages they could not read.
