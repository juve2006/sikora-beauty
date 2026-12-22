# Architecture

ROSYNASKIN is an online store for professional skincare from nine brands (Dr.Spiller, Glymed+,
Innoaesthetics, Me line, Dermafirm, Braderm, Institutum, Mediceuticals, Lipss) and beauty gadgets; the repository, its spec
and the services behind it keep the earlier name, `sikora-beauty` (GLOSSARY). It serves shoppers who do not know which
professional product suits them: they find care by zone, skin type, skin condition and skin
concern — alone, through the care finder or through the cosmetologist — in Ukrainian or English,
and buy it by card, by a transfer or through a link the manager sends, delivered by Nova Poshta;
cash on delivery comes later (adr-20261109-waybills-and-prepayment-only-start). The owner and the
cosmetologist, who are not technical, run catalog, orders and consultation requests in the admin.
Source: spec `sikora-beauty`.

## Built

The walking skeleton: one Next.js 16 application with Payload 3 inside it, on Postgres
(adr-20261028-next-payload-single-app).

- **Storefront** — `src/app/[locale]/` is its own root layout, beside `(payload)` and not
  above it: Payload's admin breaks under a `[locale]` segment (payload#10675). `src/proxy.ts`
  first asks for the site password until the launch (adr-20261029-site-password) — of every request
  but monobank's webhook (adr-20261106-card-payment-on-monobanks-page), the cron that reconciles
  its invoices (adr-20261109-card-reconciliation) and a product's marked photo
  (adr-20261113-product-photos-marked-when-shown) — then
  (next-intl) routes `uk` at `/` and `en` at `/en` and skips `/admin`, `/api`, `_next` and
  files. It never picks a language from the browser or a cookie: with detection on, `/`
  redirected an English browser to `/en` and the switcher could not get back; `src/i18n/request.ts` takes the locale from `next/root-params`; strings in
  `messages/*.json`, kept to the same keys by `scripts/check-messages.mjs` in CI.
  - Its look is Tailwind CSS v4 and shadcn/ui on theme tokens in `src/app/[locale]/globals.css`,
    which only this layout imports, so the admin never gets the storefront's styles; the owner's olive
    and cream, Onest for text and Playfair Display for headings, a light and a dark theme set before
    the first paint by an inline script in the layout, and the strip over the header a token scope of
    its own (adr-20261112-storefront-look-rosynaskin, adr-20261112-header-strip-and-banner). The owner
    may replace the olive, the cream, the shelf's colour and the highlight in the admin,
    «Сторінки → Кольори сайту» (the global `site-colours`, hers alone): `(shop)/layout.tsx` reads it through `getSiteColoursCss`
    (`site-colours.actions.ts`) and renders a `<style>` of every colour token of the three blocks,
    made from her four by `palette()` (`src/lib/palette.ts`) but the error red, the store's in any case,
    which `globals.css` stays the default of;
    a read that fails keeps `globals.css` and logs why (adr-20261213-site-colours-from-the-admin). A link to the other language is a plain `<a>`, never
    next-intl's `Link` with `locale`: each language is its own root layout, and a client
    navigation into it renders `<html>` without the class the script set. Components take
    everything from the tokens (convention-storefront-components): shadcn's in
    `src/components/ui/`; the header's in `src/components/shared/header/` — `SiteHeader`
    (`index.tsx`), `TopBar`, `Logo`, `LanguageSwitcher`, `ThemeToggle`, `MainMenu`, `MobileMenu`, `AdminLink`,
    `FavoritesLink`, `CartLink`, `AccountLink`; a page's blocks in `src/components/shared/blocks/`; the product's in
    `src/components/shared/product/` — price, availability, the card and its no-photo placeholder,
    `FavoriteButton`, `AddToCart`;
    the catalog's in `src/components/shared/catalog/` — the filters, the sort, the list with its
    pages; the search's in `src/components/shared/search/` — `SearchDialog` and the suggestions it
    shows; the account's in `src/components/shared/account/` — `AccountDialog`, the forms of sign-in
    and registration and their fields. A component only one page shows lives in that page's route folder: the gallery and
    delivery and payment in the product page's, the category chips in
    `/catalog/<slug>`'s, the cart's lines, the checkout form and the delivery fields in `/cart`'s,
    the questions and the routine in `/care-finder`'s.
  - `Logo` is the client's ROSYNA SKIN wordmark as SVG paths traced from their artwork, filled with
    the text colour of wherever it stands; the footer's carries YOUR BEAUTY EDIT under it. Its link is
    named by the words it shows, «ROSYNA SKIN», so a voice command finds it. A new artwork is traced
    again, not set in a font; the header's is at most 128 px wide on a phone, or the header breaks
    into two lines at 360 px (task `rosyna-skin-name`). Its paths are `src/lib/wordmark.ts`, which
    the mark on product photos draws too: a newly traced artwork changes that mark, so
    `MARKED_PHOTOS` moves to its next version with it.
  - The header: every page under `(shop)/` gets it from `(shop)/layout.tsx`. On top, `TopBar`, olive in
    both themes (`.top-bar` in `globals.css`): free delivery from `FREE_DELIVERY_FROM`, «Акції» (the
    admin's page `promotions`) and, from `sm`, the language and the theme; under it the logo, the menu
    and the icons in the page's colours (adr-20261112-header-strip-and-banner). It stays on the screen
    as a page scrolls, whole (`sticky`, the developer's wish, after sisters.co.ua), under the
    dialogs' z-50. So `scroll-pt` on `<html>` holds its height, to keep what the keyboard focuses
    out from under it, and the catalog's panel scrolls itself in a low window. `SiteHeader` reads the
    menu with `getMenu` (`category.actions.ts`) — the zones with their categories and the skin
    concerns, in the admin's order — beside fixed links to the brands, the about page, the blog and
    «Консультація», and with `isFinderOn` (`finder.actions.ts`) whether to link the care finder (Care
    finder, below): the catalog's menu does not know the finder. A zone marked «Окремий пункт меню»
    (beauty gadgets) is an item of its own too; the skin concerns and the collections are hidden by
    `SHOW_CONCERNS_AND_COLLECTIONS` (adr-20261112-storefront-look-rosynaskin). From `xl` the logo, the
    menu, centred, and the icon buttons share one row, the buttons in the client's mockup's order —
    search, favorites, the account, the cart; from `md` the menu has a row of its own. Below `md`, on a
    phone, the menu is `MobileMenu`, a sheet from the left; below `sm` the language
    and the theme move into that sheet and the buttons left in the header are 32 px, so it keeps
    one line at 360 px. «Обране» is `FavoritesLink` (Favorites, below), «Кошик» `CartLink` (Cart
    and orders, below), the account `AccountLink` (Accounts, below). «Пошук» opens `SearchDialog` (Search, below). «Адмінка» is
    `AdminLink`, which asks `/api/users/me` from the browser and checks the answer with
    `adminSession`: the storefront's one call from the browser to Payload's own API, so no page
    reads the cookie and product pages stay cached. The layout reads Payload, so a page the build
    would prerender is `force-dynamic` (RULES.md, adr-20261030-header-menu-and-pages-from-payload).
  - Footer: `SiteFooter` (`src/components/shared/footer/`, from the same layout) takes the header's
    `getMenu` and `isFinderOn`, and `getContacts` (`contacts.actions.ts`) reads the global `contacts`,
    «Сторінки → Контакти», which both roles keep. What is left empty is not shown, and with nothing
    filled in the column goes, so the store never needs a contact it does not have. The shopper's
    column links `/blog`, `/delivery` (returns inside it), `/terms` (the public offer) and `/privacy`, pages
    from the admin in sisters.co.ua's shape, which the checkout's consent line links too. The block is the
    page's cream under a line, and renames `--foreground` and `--muted-foreground` to `--primary` for
    what is inside, so its text and `Logo` are olive without a variant of their own.
  - The way back up: `BackToTop` (`src/components/shared/back-to-top/`, from the same layout) and the
    admin's own (`src/components/admin/back-to-top.tsx`, a Payload provider, as that is what reaches
    every admin page) share `src/lib/back-to-top.ts`, as they share no styles.
  - The admin's look is Payload's UI with its buttons in the store's colour and its «are you sure»
    dialogs centred (`src/app/(payload)/custom.scss`). Payload's bulk publish dialog takes no count
    and its status row takes no item, so `PublishCount` and `PublishedAt` (`src/components/admin/`)
    add theirs from the slots beside them, by Payload's class names: a Payload upgrade can move
    those, and `tests/e2e/admin-look.spec.ts` is what notices. The publication date is the latest
    published version's, not a field. `useIntersect` keeps a batch's first entry, so a relationship
    cell can act on where the page sat in the frame the nav stands open; `custom.scss` keeps the
    page's width in that frame, or a list with text over it loses its brands on a phone.
  - Pages: the collection `pages`, admin group «Сторінки» — a title, a slug and blocks: `hero`,
    `products`, `skinType`, `tiles`, `brands`, `posts`, `consultation`, `text` (`src/collections/page-blocks.ts`); `brands`
    is typed `BrandsBlock`, `posts` `PostsBlock` and `skinType` `SkinTypeBlock`, as GraphQL would name their types after the collections. The slug `home`
    is `/` (`(shop)/page.tsx`), any other `/<slug>` (`(shop)/[slug]/`); `/home` is 404, and a slug
    that names a section of the store is refused (`RESERVED_SLUGS`). `getPage`
    (`src/lib/actions/page.actions.ts`) reads one; `PageBlocks` renders the blocks in the admin's
    order, under the page's own heading unless a banner or a `skinType` block opens them and no `children` (a post's day and cover) are given; a banner spans the column's full
    width, and the page's banners, wherever they stand, are one `HeroSlider` at the first one's place (`groupBanners`,
    `src/lib/blocks.ts`; adr-20261217-a-pages-banners-are-one-slider). A banner without a title is the owner's
    finished picture, shown whole and linked; its optional phone photo replaces the photo below `sm`
    (adr-20261217-banner-photo-above-text-below-lg). The home page with no page
    shows the store's title and description. A block that reads the store's data (`Tiles`,
    `ProductsBlock`, `BrandsBlock`, `PostsBlock`) hands it to a component that only shows it (`TileGrid`,
    `ProductGrid`, `BrandStrip`, `PostGrid`),
    which `/canvas` feeds with samples. A `products` block takes its products from a collection, a zone or
    category, or a brand, never from a list of the owner's own, which would keep showing what sold out
    (`getBlockProducts`, `page.actions.ts`, which resolves a zone as the catalog's page does), and links that
    page. Its look is cards, a Shelf (`ProductShelf`) or the Showcase (`ProductShowcase`): the last two take
    only what is in stock and a category's brands in turn, since its newest are often one brand's, and stand
    each pack by its cut-out (`getShelfProducts`, `product.actions.ts`), or on a white tile while it has none. A
    pack's size comes from its cut-out's shape (`packWidth`, `src/lib/shelf.ts`), as nobody measured the
    real ones. A `skinType` block (`SkinTypeRoutine`, a client component) has a button for each skin type and
    the pressed one's routine, a product a step (`getSkinTypeRoutines`, Care finder, below); every type's comes
    with the page, so a press asks the server nothing. `PageBlocks` reads it before it chooses the page's
    heading: with no product, or no title (an English one alone leaves the Ukrainian page none), the block is dropped (`shownBlocks`),
    and the next one may open the page.
    A block left with nothing to show, or whose category or brand was deleted, is hidden. Pages
    have no drafts: a save is live at once (adr-20261030-header-menu-and-pages-from-payload).
  - The blog: the collection `posts`, «Сторінки → Блог» — a title, a slug, a day (`publishedAt`), a
    summary, a cover and the pages' blocks, with drafts; a visitor reads published posts only and
    versions are staff's (adr-20261114-blog-posts-from-page-blocks). `getPosts` and `getPost`
    (`src/lib/actions/post.actions.ts`) read them; `/blog` (`(shop)/blog/`) lists twelve a page, the
    newest first, in `PostGrid` of `PostCard`s (`src/components/shared/blog/`), and `/blog/<slug>`
    renders a post through `PageBlocks` with `PostDate` and its cover under the heading. The block
    `posts` (`PostsBlock`) shows the newest three on any page. Dates are formatted by next-intl in
    Europe/Kyiv (`src/i18n/request.ts`).
  - The product page, `/product/<slug>` (`src/app/[locale]/(shop)/product/[slug]/`): the fields the
    spec names, the gallery, delivery and payment, related products; a draft or an unknown slug is
    404. Nothing is rendered at build (`generateStaticParams` returns `[]`): a page renders on its
    first visit and is kept until a catalog save revalidates it. Its metadata carries canonical and
    `hreflang` URLs and a JSON-LD `Product` with its `Offer`; absolute URLs are resolved against
    `SITE_URL` (`src/lib/constants/index.ts`), Vercel's own addresses until the production host
    sets its own.
    «Додати в кошик» (`AddToCart`) puts the product in the cart and then links to it; out of
    stock it is disabled. Delivery and payment state the checkout's terms: Nova Poshta, free from
    `FREE_DELIVERY_FROM`, below it at Nova Poshta's rates, paid on delivery; the goods paid by a transfer or a card, on the site or by a link the
    manager sends.
  - The catalog's lists: `/catalog/<slug>` (a zone or a category; the header's menu links
    them), `/skin-type/<slug>`, `/concern/<slug>` and `/brand/<slug>` (the landings a product
    page's terms and brand link to; `landing.tsx` makes them, without the page's own facet), and
    `/collection/new|bestsellers|sets|minis` — a collection is a product flag (`COLLECTIONS` in
    `src/lib/constants`), not a document, so an unknown one is 404 without a query. `/brands`
    shows the brands that have a published product (`getBrands`), by name, each as a tile with its
    logo (`BrandTile`, on the page's background inside a thin line, the client's reference of
    2026-12; a pointer darkens its line and fill a tone, as on the zones' tiles), the name while it has
    none; the block `brands` shows the same as one row of exactly two, three or four tiles (phone, sm,
    lg), which arrows in its heading row move a screenful at a time once the brands outgrow it, an
    arrow that can move nothing disabled (`BrandStrip` on shadcn's Carousel, without a loop: seven
    brands past a row of four would loop by three or not at all; the client asked for arrows instead of
    a scrollbar), and a brand's landing, when it has a logo, its tile beside its title. It
    is `force-dynamic`, as it reads no `searchParams`. Filters, sort and page live in the URL's
    query and are applied on the server: a list reads `searchParams`, so it renders on every
    request — never at build, never cached — and a published product or a new price shows at once. A page fetches every
    published product of its zone or term in one query and `src/lib/listing.ts` filters,
    counts, sorts and slices them in memory (ponytail: fine for hundreds of products; a database
    query per facet when one zone holds thousands). A click on a filter ticks it at once
    (`useOptimistic`) and pushes the new URL; on a phone the filters open in a bottom `Sheet`.
  - `/canvas` (`src/app/[locale]/(shop)/canvas/`) shows every component in every variant; in
    production only to staff.
- **Admin** — `src/app/(payload)/` is generated by Payload and left untouched; the admin speaks
  Ukrainian only; its own components are in `src/components/admin/`, on Payload's UI. Payload
  collections, one per file in `src/collections/` and listed in its `index.ts`: `users` (Payload
  auth), `customers` (Accounts, below), the catalog's, `consultation-requests`, `pages`, `posts`, `search-synonyms`, `search-misses` and
  `orders`. Payload globals, one per file in `src/globals/` and listed in `payload.config`'s
  `globals`: `care-finder`, `contacts`, `payment-details`, `site-colours`.
  Every row of `users` is an owner or a cosmetologist; a shopper is a row of `customers`, and no
  rule takes them for staff. `src/lib/access.ts` holds who may do what, and every collection takes
  its access from there (adr-20261029-admin-roles, adr-20261103-customer-accounts).
- **Catalog** — the admin group «Каталог». The storefront reads it through
  `src/lib/actions/product.actions.ts` — `getProduct` and `getRelated`, published products only, a
  draft among related products left out, `getListingProducts` for the lists and `getShelfProducts` for a
  shelf — and
  `category.actions.ts` — `getCatalogTerm`, `getSkinTerm`, `getFacets`; it derives what a page
  shows from a product in `src/lib/product-page.ts`, what a list shows from its products and query
  in `src/lib/listing.ts`: within a facet values are OR, across facets AND, and a value's count
  ignores its own facet's choice. Where each piece goes is adr-20261030-code-layout-nextjs-store.
  - Brands, each with a logo or none (an upload to `media`, not localized; set null when the photo
    is deleted). A tile shows it in the brand's own colours and, in the dark theme, white, so one
    mark on transparency serves both themes; zones and categories as one tree in `categories`: a zone has no parent, a category's
    parent is a zone (`validate`). A zone with categories cannot be deleted (`beforeDelete`): the
    database would set their parent to null and turn them into zones. Nor can a brand that a product
    names, in `products` or in its latest version (a draft saved over a published product lives only
    there): the database would set the product's brand to null, and the brand is required. `fullTitle`
    («Обличчя → Очищення») tells apart categories with the same title in pickers. Skin type, condition and concern are three Payload collections from
    one function, not selects, so the cosmetologist can add a term without a deploy.
  - Products have drafts; anonymous readers see published ones only (`access.read`). Drafts and
    the admin's publication date rest on versions, so they stay on with Payload's default limit:
    it deletes a product's oldest versions whatever their status, and a low limit could delete the
    published one. Their tab is hidden (the developer, 2026-11-04); `/versions` still opens by its
    URL. Price is
    integer kopiyky, typed in hryvnias through `PriceField`. The product rules — made to order
    needs days, INCI needs its source — are in `src/lib/validators.ts`, and the fields validate
    with them.
    Payload skips validation on a draft, so these rules hold from publishing on; an import or AI
    draft may store an incomplete product. The prices alone are checked on a draft too (a field
    hook): money is integer kopiyky everywhere. A discount is a second price, `salePrice`, below the
    price on every save, a draft's too (`saleBelowPrice`); what a product costs is `paidPrice`
    (adr-20261217-a-discount-is-a-second-price).
  - English texts are Payload's `en` locale. There «Перекласти з української» (`translate-button.tsx`)
    fills the product's empty texts from its Ukrainian version through Chrome's built-in Translator
    API — desktop Chrome and Edge, free, the text never leaves the machine — and saves nothing; it
    marks the product «Чернетка AI», so a person reads the result before it is published. Payload checks `required` only in the locale
    being saved, so a `beforeChange` hook refuses to publish from another locale a product with no
    Ukrainian name.
  - Texts written by AI or brought by the import wait for a person
    (adr-20261030-ai-drafts-and-review), but for the developer's brand-site scripts on a product
    already on the storefront (adr-20261212-brand-site-content): `products.review` is «Чернетка AI», «Імпорт» or
    «Перевірено», and `requireReview` refuses to publish the first two; one status covers both
    languages. «Заповнити з AI» (`ai-draft.tsx`)
    sends the brand's pasted material to `POST /api/products/ai-draft` (`ai-draft-endpoint.ts`, its
    SDK call in `src/lib/ai-draft-call.ts`), where Claude Haiku drafts the Ukrainian texts against a schema with no INCI; the form fills
    what is empty and marks the product «Чернетка AI». Words of a medical claim are flagged as they
    are typed (`src/lib/claims.ts`, `claims-warning.tsx`), never blocked.
  - A slug is one per document, not localized, transliterated from the Ukrainian name (national
    system, `slugify` in `src/lib/utils.ts`, the field in `src/collections/slug-field.ts`): a localized slug has no fallback, so a product without an English slug
    would not be found on `/en`. A slug typed by hand is transliterated the same way: a list's URL
    carries slugs unencoded and comma-joined and drops any that is not `[a-z0-9-]`. A typed slug
    with nothing to transliterate (punctuation only) gives way to the name's, as the field's hint
    promises.
  - Photos in `media`, stored in Vercel Blob (adr-20261028-media-on-vercel-blob). A photo's `url`
    is its public Blob URL (`disablePayloadAccessControl`), not `/api/media/file/…`, which the
    site password closes to `next/image`'s own request (adr-20261029-site-password);
    `images.remotePatterns` admits only our store's host, read from `BLOB_READ_WRITE_TOKEN`.
    Locally photos stay on `/api/media/file/`. The move to R2 needs the same: public URLs, and
    their host in `remotePatterns`. The admin crops a photo in Payload's edit drawer with `sharp`,
    which `buildConfig` gets for that and which, so given, re-encodes every WebP, GIF and TIFF
    upload once (WebP q80); a file the server writes takes Blob's random suffix
    and one the browser uploads a random tail (`src/lib/upload-names.ts`), which it keeps when the
    server re-encodes or crops it in the same save, so a cropped or replaced
    photo gets a new name and a new marked address; photos have no focal point
    (adr-20261130-photo-crop-with-sharp). A product's photos reach the storefront only through
    `productPhotos()` (`src/lib/product-page.ts`) — but for the cut-outs on a shelf, which `getShelfProducts`
    gives from their own address, with no mark — as `/api/photo/v2/<id>/<filename>`: a root endpoint
    of Payload (`src/lib/watermark.ts`), past the site password and admitted by
    `images.localPatterns`, fetches the original from its `url` and answers it with the store's mark
    where cosmetika's stood, covering it on a plain backdrop, and the backdrop carried out to the
    card's frame of 316 × 340, cached for a year (adr-20261114-mark-in-cosmetikas-place). A banner's photo (its upload, through `getImageProps`) and a text block's (`photos()`) carry no mark; the admin and
    the Merchant Center feed read the clean `url` (adr-20261113-product-photos-marked-when-shown).
    REST and GraphQL read `media` for staff only; the Local API and a file's own address read it for
    anyone, so the storefront still populates a product's photos (adr-20261114-media-api-staff-only).
  - A change the storefront can see calls `revalidatePath('/', 'layout')`; a draft save does not,
    and scripts pass `context.disableRevalidate` (outside a Next request it throws).
  - `npm run seed:catalog` creates the missing zones, categories, vocabularies, brands and pages by slug,
    and the care finder's draft, off, while it has neither questions nor steps; it never overwrites
    what the cosmetologist changed.
  - The developer's scripts in `src/db/` (`payload run`, on the developer's machine, never on the
    host) bring the brands' own sites into the catalog (adr-20261212-brand-site-content):
    `brand-texts` the texts and Dr.Spiller's photos of products we have — published at once on a
    product already on the storefront unless its latest draft holds someone's edit, a draft on the
    rest — and `brand-products` new products as drafts; what they share (`brand-pages.ts`) includes the scripts the developer runs in
    a tab of totispharma, and the sites themselves are in `src/lib/brand-sites.ts`. `photo-white`
    remakes every product photo on white without the podium (adr-20261212-photos-on-white): the
    cut-out and the frame in `src/lib/photo-white.ts`, the model loaded from `.ai/runtime/photo-white/`,
    never from the project's dependencies; published at once on a product on the storefront after the
    developer has looked through its before/after sheet, or joined to the draft that holds someone's
    edit, where `brand-texts` passes the product over. `photo-cutouts` puts a cut-out beside
    each photo, in the photo's `cutout`, after the developer has looked through its sheets
    (adr-20261221-product-cutouts-beside-photos): the cutting in `src/lib/photo-cutout.ts`, no model;
    products and galleries are not written, a cropped or replaced photo loses its cut-out, and the list
    of «Фото» leaves the cut-outs out. What the two photo scripts share is `photo-files.ts`.
  - The owner's «Імпорт» page (`/admin/import`, a Payload admin view) brings our brands' products
    from cosmetika.com.ua as drafts, five per request, and applies a CSV of prices whole or not at
    all; its endpoints sit on `products` (`import-endpoints.ts`) and refuse anyone but the owner
    (adr-20261029-catalog-import). It reads the store's public addresses, as its Store API is
    closed (adr-20261103-import-from-public-pages).
- **Consultation** — a shopper's request to be contacted by the cosmetologist
  (adr-20261030-consultation-requests). `ConsultationDialog` (`src/components/shared/consultation/`)
  opens from «Консультація» in `SiteHeader` and «Запитати косметолога» on a product page, which
  passes its product; Cloudflare Turnstile's invisible widget is `turnstile.tsx`. The form's
  action and the server action `requestConsultation` (`src/lib/actions/consultation.actions.ts`)
  check the same `consultationRequest`; then Turnstile (`src/lib/turnstile.ts`), then the
  `consultation-requests` collection (admin group «Запити»), which no role creates through the
  API and whose sent fields no role changes — only the status. Telegram is told in `after()`.
  From a routine the dialog passes the care finder's answer ids; `requestConsultation` reads the
  questionnaire in Ukrainian and stores `finderAnswers`, a line «Питання — відповідь» each, so the
  cosmetologist reads them as they were sent (adr-20261101-care-finder-answers-to-terms), and
  Telegram carries them (adr-20261102-orders-and-answers-in-telegram).
- **Search** — products by name, brand or active ingredient, in either language and either
  script (adr-20261031-search-in-memory). «Пошук» in `SiteHeader` opens `SearchDialog`
  (`src/components/shared/search/`): from two letters, up to six products through the server
  action `suggestProducts` (`suggest.actions.ts`), which never writes. Enter or «Усі результати»
  opens `/search?q=` (`(shop)/search/`, `noindex`, `force-dynamic`): up to 48 cards, or
  `SearchEmpty` with the way to the brands and to the cosmetologist. Both call `searchProducts`
  (`search.actions.ts`, `server-only`), which reads every published product's names, brand and
  actives and the synonyms, and ranks them in memory with `findProducts` (`src/lib/search.ts`,
  pure). Its normalisation is `slugify`'s transliteration: changing `slugify` changes what search
  finds. Admin group «Пошук»: `search-synonyms` (groups of spellings, one per line; both roles
  keep them) and `search-misses` — the queries the results page found nothing for, written in
  `after()` by `recordSearchMiss` alone, at most `SEARCH_MISSES` different ones.
- **Favorites** — the products a shopper marked with a heart, kept in their browser
  (adr-20261031-favorites-in-the-browser). `src/lib/favorites.ts` keeps the ids in localStorage
  on `browserStore` (`src/lib/browser-store.ts`, behind `useSyncExternalStore`), which the cart
  shares; the server and the first render see none, so no page reads a cookie. `FavoriteButton`
  sits over each `ProductCard`'s photo — beside the card's link, not in it — and under the cart
  button on a product page; `FavoritesLink` in `SiteHeader` shows the count. `/favorites`
  (`(shop)/favorites/`, `noindex`, `force-dynamic`): `FavoritesList` asks the server action
  `productCards` (`product-cards.actions.ts`) for the cards through `getListingProducts`, shows
  them through `FavoritesView`, and takes out of the favorites what the server did not return.
- **Cart and orders** — guest checkout, launch step 1 (adr-20261101-cart-and-checkout,
  adr-20261028-own-orders-collection). `src/lib/cart.ts` keeps `[{id, qty}]` in localStorage on
  `browserStore`; «Додати в кошик» on a product page adds one, and so does «У кошик» under every
  `ProductCard` (`AddToCart` with the product's name: «У кошик: <product>» to a reader, then «У
  кошику» → `/cart`); `CartLink` in `SiteHeader` counts the units. A card shows its photo in the
  frame `aspect-photo`, the brand in capitals, the name, the short description (two lines at most),
  the volume, its availability only when it is not in stock, and the price at the foot of the text,
  so the prices of a row keep one line; during a discount the price paid, the regular one crossed
  out after it (`ProductPrice`). `/cart` (`(shop)/cart/`, `noindex`, `force-dynamic`): `CartList` gets the cards from
  `productCards` and shows them through `CartView` — the lines (`CartLine`), the total and
  `CheckoutForm` under it. The form and the server action `placeOrder` (`order.actions.ts`) check
  the same `orderRequest`; an order the same form has placed already, found by the return token the
  browser made for it (`returnTokenFor`), is the answer; then Turnstile, then `priceOrder` (`src/lib/orders.ts`,
  pure) reprices from the database and answers `changed` when the total is not the one shown, or the
  order is created with that token. A transfer to the store's account
  (adr-20261106-transfer-to-the-store-account) is offered when the global `payment-details`
  («Продажі → Реквізити для оплати», the owner's) is filled in — the `/cart` page reads it with
  `getPaymentDetails` (`payment.actions.ts`, `server-only`) — and `CartView` finds every line in
  stock (`canPrepay`); `placeOrder` checks both again. A card on monobank's page is offered on the
  same terms while `MONO_TOKEN` is set; the form then asks for the receipt's address and, once the
  order is placed, pays it through Payments (below). `/cart/thanks?t=<token>` reads the order's
  number, sum and payment by its token (`getReturnedOrder`, which first asks mono of a card that may yet
  be paid) and, for a transfer neither paid nor cancelled, shows the details with copy buttons; for
  a card, whether it paid; is not paid yet or waits for the bank, with mono's page to go on with; or
  failed, with another try while it may have one;
  without a known token it names no order. The `orders` collection (admin group
  «Продажі»): no role creates one through the API, the snapshot and what the shopper sent are
  read-only, the status and the payment status move forward only (`canMoveStatus`,
  `canMovePayment`), the return token is read by nobody, and the manager's note is free. A save goes
  through only while the order is as it was read (`keepNewer`,
  adr-20261222-an-order-is-saved-only-as-it-was-read). The order's
  page prints the store's own documents (`OrderDocuments`, `src/components/admin/order-documents.tsx`):
  the packing slip and the sales invoice, HTML pages that `GET /api/orders/:id/document/:kind`, an
  endpoint of the collection, builds with `src/lib/order-documents.ts` (pure) for an admin role
  alone; the sales invoice's supplier is the payment details. Telegram is told in `after()`, from the saved order
  (adr-20261102-orders-and-answers-in-telegram). Playwright (`tests/e2e/`, the CI job `e2e`) orders
  through the real pages against a Nova Poshta stub.
- **Care finder** — questions that lead to a routine (adr-20261101-care-finder-answers-to-terms).
  The Payload global `care-finder` (`src/globals/care-finder.ts`, «Каталог → Підбір догляду», both
  roles) holds `enabled`, the questions with the skin terms each answer means, and the routine's
  steps with their categories; off, the menu has no item and `/care-finder` is 404.
  `finder.actions.ts` (`server-only`) reads it — `getFinder`, `isFinderOn` — and `getRoutine` takes
  the steps' published in-stock products through `getListingProducts` and ranks them with
  `routine` (`src/lib/finder.ts`, pure, with `profile` and `answersText`). `getSkinTypeRoutines` reads the same
  steps, on or off, for the page block `skinType` and ranks each type's products with `routineBySkinType`. `/care-finder`
  (`(shop)/care-finder/`, `force-dynamic`): `FinderQuestions`, one question a screen in the
  browser, pushes the answer ids to `?a=`; the page then renders `Routine` (`noindex`), whose
  «Отримати консультацію» carries them (Consultation, above). Answers are validated by
  `finderAnswers` (`validators.ts`).
- **Accounts** — a shopper's registration, sign-in and cabinet, and staff's way in
  (adr-20261103-customer-accounts, adr-20261103-phone-sign-in). The collection `customers` (admin
  group «Продажі») is Payload auth with `verify`; only the owner changes or deletes one through the
  API. A shopper signs in by a number or an email, staff by email; a number is one account's and
  nobody proves it. A shopper may also come in by Google (adr-20261104-google-sign-in): the button in
  `OtherWays` links to `/api/customers/google` and its callback, both in
  `src/collections/customer-endpoints.ts`, which decides whose account it is and opens the session;
  `src/lib/google.ts` speaks to Google. `/account`
  (`(shop)/account/`, `noindex`, `force-dynamic`): signed out, the forms; a shopper, their data and
  orders; staff, a redirect to `/admin`. `/account/verify?token=` and `/account/reset?token=` are a
  letter's pages. The server actions are in `account.actions.ts` — `signIn`, `register`,
  `resendVerification`, `requestReset`, `resetPassword`, `signOut`, `updateProfile`, `isSignedIn` —
  and the reads in `customer.actions.ts` (`server-only`). Turnstile stands in front of registration,
  a request for a letter, sign-in by number and a new number in the profile; sign-in by email passes
  none, as `/api/customers/login` takes it anyway, though not from another site's page. `AccountLink` and the menu sheet's item link
  to `/account` and read no session, so cached pages stay cached; a plain click asks `isSignedIn`
  (`useAccountEntry`) and, signed out, opens `AccountDialog` over the page, where a shopper stays
  after signing in. `/cart` fills the form from `currentCustomer`, and
  `placeOrder` ties the order to the session (`orders.customer`). `src/lib/auth-writes.ts` wraps the
  database adapter's `updateOne`, as Payload writes an auth row whole from a snapshot: only an
  operation `markAccessWrites` marked changes who may get in (RULES.md).
- **Mail** — `src/lib/email.ts`: `@payloadcms/email-nodemailer` over SMTP from the `SMTP_*` variables;
  a Production build without them fails, and elsewhere an adapter sends nothing. It holds the letters,
  whose texts come from `messages/*.json` in the account's language. Payload sends a letter inside
  its transaction, so SMTP has timeouts of seconds, and `requestReset` sends reset letters one at a
  time per process (adr-20261103-customer-accounts).
- **Delivery** — Nova Poshta's settlement and warehouse search for the checkout
  (adr-20261101-cart-and-checkout). `DeliveryFields` in `/cart`'s folder calls the server actions
  `findSettlements` and `findWarehouses` (`delivery.actions.ts`, an answer cached 12 hours), which
  call `src/lib/novaposhta.ts`. `NOVA_POSHTA_API_KEY` is optional; any failure turns the two fields
  into plain text ones. Waybills come from the same module, not `server-only` as `payload.config`
  loads it (adr-20261109-waybills-and-prepayment-only-start): `POST /api/np/waybill`, a root endpoint
  of Payload behind an admin role, takes the order in one conditional statement before asking Nova
  Poshta, and the order's `WaybillField` (`src/components/admin/`) shows what `waybillBlock` and
  `waybillPayer` (`src/lib/orders.ts`) decide for the server too: whether the button may make it, and
  who pays the delivery — the store, in cash at the branch, from `FREE_DELIVERY_FROM` on
  (adr-20261112-header-strip-and-banner), the recipient below it. Without `NOVA_POSHTA_SENDER_CITY` and
  `NOVA_POSHTA_SENDER_WAREHOUSE` it is off. `GET /api/np/track`, a daily Vercel cron with
  `CRON_SECRET` (`src/lib/cron.ts`), past the site password, writes each parcel's code and words on
  the order and tells Telegram of one nobody collected; it moves neither the order's status nor its
  payment.
- **Payments** — a card paid on monobank acquiring's page right after the order
  (adr-20261106-card-payment-on-monobanks-page). The checkout calls the server action `payByCard`
  (`card.actions.ts`) with the order's return token: `src/lib/monobank.ts` makes the invoice for the
  database's sum with the basket for Checkbox's receipt, the order keeps `monoInvoiceId` and the page it
  is paid on (`monoPageUrl`), and the browser goes to mono, «Back» from where leads to the thank-you
  page (`toMono`, adr-20261222-card-payment-goes-on-with-the-same-invoice); no invoice turns the payment into a link the manager sends. mono's webhook,
  `POST /api/mono/webhook`, is a root endpoint of Payload from the same module, registered in
  `payload.config` and past the site password: its signature first, then `settle` moves the order's
  payment status in one conditional statement, past `keepPaymentForward`, which refuses anyone
  changing a card's through Payload; `movesTo` (`src/lib/orders.ts`) names where from. A webhook may
  be lost, so mono is also asked (`invoiceStatus`), by the same `settle`: on the shopper's way back
  (`getReturnedOrder`, three seconds) and by `GET /api/mono/reconcile`, a daily Vercel cron with
  `CRON_SECRET`, also past the password (adr-20261109-card-reconciliation), of cards that wait and of
  failed ones whose order changed in the last two days. Money for a cancelled order is told in Telegram as money to give back. A card that failed, or
  got no invoice, may be tried again from the thank-you page (`RetryForm`, `payByCard`), for three days
  or, once the manager confirmed the order, at any time. `MONO_TOKEN`
  is optional; e2e points `MONO_API_URL` at `tests/e2e/mono-stub.mjs`, and Production refuses it.
- **Notify** — `src/lib/telegram.ts`: plain-text messages to the owner's Telegram group
  (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`; without them nothing is sent): consultation requests
  and orders, each kept within Telegram's limit with its link to the admin
  (adr-20261102-orders-and-answers-in-telegram). It knows the types of what it tells and how money
  is written, and no domain's code.
- **Errors** — Sentry, only where `NEXT_PUBLIC_SENTRY_DSN` is set, which is Production
  (adr-20261105-errors-in-sentry). `src/instrumentation.ts` on the server: `onRequestError` for a failed
  render, `captureConsoleIntegration` for what a server action caught and logged. Payload answers its
  own errors, so `hooks.afterError` in `payload.config` reports those from 500 up.
  `src/instrumentation-client.ts` and `src/app/global-error.tsx` in the browser, on `@sentry/browser`.
  All pass `keepWhatFailed` (`src/lib/sentry.ts`). The host's own log, with or without Sentry, gets an
  error through `src/lib/server-log.ts`: Payload's logger options and the console wrapped in
  `register()` (adr-20261106-values-out-of-server-logs).
- **Configuration** — `src/payload.config.ts` reads the environment through `src/lib/env.ts` (Zod;
  an error names variables, never values). Content localization `uk`/`en`, `uk` default and
  fallback.
- **Schema** — migrations in `src/migrations/`, applied before every Production deploy; a Preview
  never migrates; locally Payload pushes the schema itself. CI fails when a collection changes
  without a migration.
- **Development host** — Vercel Hobby + Neon; Production behind the site password, Previews behind
  Vercel Authentication (adr-20261029-site-password). Vercel's GitHub App
  deploys every push: `master` → Production (migrations, then the build), other branches →
  Preview (build only, same database); CI runs on pull requests and all of e2e again on a push to
  `master`, and neither is a gate before the deploy (adr-20261028-vercel-git-deploys). Photos in one Vercel Blob store shared by every
  environment (adr-20261028-media-on-vercel-blob).

## Intended — not built yet

Everything below is a decision, not a description of code. The task that builds a part moves it
out of this heading.

### Domains

One Next.js application with Payload CMS inside it (adr-20261028-next-payload-single-app);
frontend and backend are separated by folders, not services. A domain is a set of files, not a
folder of its own: its collection in `src/collections/`, its reads and mutations in
`src/lib/actions/<x>.actions.ts`, its integrations in `src/lib/<x>.ts` — their pure parts; a call
an endpoint makes may sit in the endpoint, as the import's does, or in `src/lib` when a script makes
it too, as the AI draft's (`ai-draft-call.ts`) — its schemas in
`src/lib/validators.ts` (adr-20261030-code-layout-nextjs-store).

- **Storefront** (`src/app/[locale]/`, `src/components/shared/`, `src/components/ui/`,
  `src/i18n`, `messages/`) — pages in `uk` at `/` and `en` at `/en` — the layout, its look,
  `/canvas`, the header, the pages, the product page, the catalog's lists, the consultation dialog,
  search, favorites, the cart and the care finder are built (above). Knows domains through
  their actions, their pure helpers (`src/lib/listing.ts`, `src/lib/product-page.ts`,
  `src/lib/shelf.ts`) and their schemas (`src/lib/validators.ts`); never through a collection — `AdminLink`'s `/api/users/me`
  is the one exception (adr-20261030-header-menu-and-pages-from-payload).
- **Admin** (`src/app/(payload)/admin`, `src/components/admin/`) — Payload's admin in Ukrainian
  for the Owner and the Cosmetologist.
- **Catalog** (the catalog's `src/collections/`, `product.actions.ts`, `category.actions.ts`,
  `listing.ts`, `product-page.ts`) — the model, the product page's queries and the lists'
  filters and facets are built (above); collections are not. Depends on nothing else.
- **Pages** (`src/collections/pages.ts`, `posts.ts`, `page-blocks.ts`, `page.actions.ts`,
  `post.actions.ts`, `src/lib/shelf.ts`) — the store's own pages and its blog, built (above). Its blocks show catalog data through the catalog's actions, and a skin type's
  routine through the care finder's; depends on catalog and the care finder.
- **Search** (`src/lib/search.ts`, `search.actions.ts`, `suggest.actions.ts`, `search-synonyms`,
  `search-misses`) — built (above). Depends on catalog.
- **Orders** (`src/collections/orders.ts`, `src/lib/orders.ts`, `order.actions.ts`,
  `src/globals/payment-details.ts`, `payment.actions.ts`, `src/lib/order-documents.ts`,
  `src/components/admin/order-documents.tsx`) — cart repricing, checkout, the `orders`
  collection, its statuses and payment status, the store's payment details a transfer goes to and
  the order's printed documents are built (above). Depends on catalog. The payment details are orders' own, as a transfer is no
  provider's: `placeOrder` reads them.
- **Accounts** (`src/collections/customers.ts`, `src/collections/customer-endpoints.ts`,
  `account.actions.ts`, `customer.actions.ts`, `src/lib/auth-writes.ts`, `src/lib/email.ts`,
  `src/lib/google.ts`) — built (above). It meets orders in one field,
  `orders.customer`: `placeOrder` fills it from `currentCustomer`, `myOrders` reads it.
- **Payments** (`src/lib/monobank.ts`, `src/lib/to-mono.ts`, `card.actions.ts`, `checkCard` in
  `payment.actions.ts`) —
  monobank invoices, the webhook and reconciliation are built (above). Depends on orders: it reads and writes orders, and orders only know that a payment provider moves a card's
  payment status.
- **Delivery** (`src/lib/novaposhta.ts`, `delivery.actions.ts`, `src/components/admin/waybill-*`) —
  the search of settlements and NP warehouses, waybills and tracking are built (above). Depends on
  orders; orders know only the waybill's fields, and payments are not its concern.
- **Care finder** (`src/globals/care-finder.ts`, `src/lib/finder.ts`, `finder.actions.ts`) —
  questions, what answers mean, routines; built (above). Depends on catalog. Consultation depends
  on it: a request reads the questionnaire for its answers' text — the developer's decision after
  the task `care-finder`'s architecture review, against this line's earlier direction.

### Boundaries and dependency direction

- Domains depend on `catalog`, never on each other's internals; payments and delivery depend on
  orders, not the other way.
- Each external integration (monobank, Nova Poshta, Telegram, SMTP) is one module without a port
  interface; an abstraction comes with a second implementation.
- Every boundary is a Zod schema in `src/lib/validators.ts`: a storefront form and the server
  action it calls share one, as do a webhook, an import and a supplier's answer
  (`cosmetikaProduct`, `priceRow`).

### Runtime flows

1. **Browse.** A request to `/` or `/en/...` → next-intl resolves the locale → a server component
   queries Payload's Local API with the filters from the URL → HTML with the localized fields;
   a product page is cached until a Payload hook revalidates it on save, a list renders on every
   request.
2. **Order (launch step 1).** Cart in localStorage → checkout server action → Zod → reprice from
   the database → an `orders` record with a snapshot → Telegram to the owner → manager
   confirmation → a payment link (adr-20261028-two-step-launch, and
   adr-20261109-waybills-and-prepayment-only-start on cash on delivery). An order wholly
   in stock may instead be paid ahead by a transfer to the store's account, whose details the
   thank-you page shows at once; the manager's call then follows the payment and confirms the
   dispatch (adr-20261106-transfer-to-the-store-account). Built up to Telegram; the confirmation,
   the link and marking a transfer paid are the manager's, by hand. A confirmed, paid order gets its
   waybill from the admin, and a daily cron reports its parcel.
3. **Card payment (launch step 2).** Order fully in stock → a monobank invoice → redirect →
   signed webhook → verify → idempotent forward-only status change → Checkbox issues the fiscal
   receipt on monobank's side; the shopper's return and a daily cron reconcile invoices without a
   webhook, and a shopper who left goes on with the same invoice
   (adr-20261106-card-payment-on-monobanks-page, adr-20261109-card-reconciliation,
   adr-20261222-card-payment-goes-on-with-the-same-invoice).

### Deployment

Production: a Docker image built in GitHub Actions after the CI gate, pushed to GHCR, run by
Coolify on a Hetzner VPS with Postgres alongside; media in Cloudflare R2; Cloudflare in front
(adr-20261028-hetzner-coolify-hosting). Until the roadmap item `production host` builds it,
development deploys to Vercel instead — see "Built" below.

## System-wide constraints and invariants

See `RULES.md`. Content rules: adr-20261028-reviewed-ai-content-drafts. Languages:
adr-20261028-storefront-languages-uk-en.
