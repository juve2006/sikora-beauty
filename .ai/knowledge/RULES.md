# Rules and Invariants

Normative requirements for this project. Rules say how work must be done; invariants say
what must always hold. Both are enforced in review and verification. Area-specific rules
are added as sections of this file.

Nothing below is built yet; "checked by" names the check each rule gets once code exists.

## Invariants

- Money is stored and computed as integer kopiyky, never as a float. (spec `sikora-beauty`;
  checked by: Vitest on price calculation, review)
- The server reprices every order from the database; a price sent by the browser is never
  trusted; the total the browser showed is only compared, and a different one answers `changed`.
  (spec `sikora-beauty`, adr-20261101-cart-and-checkout; checked by: Vitest in
  `tests/orders.test.ts`, the e2e test's order read back from the database)
- An order keeps a snapshot of product names and prices at checkout. (adr-20261028-own-orders-collection;
  checked by: Vitest in `tests/orders.test.ts`)
- An order's status only moves forward; a repeated or late event leaves a reached status as it
  is. (adr-20261028-own-orders-collection; checked by: `canMoveStatus` in the `beforeChange` hook
  on `orders`, Vitest in `tests/orders.test.ts`)
- An order's payment status moves apart from its status and only by one table: `awaiting` →
  `paid` or `failed`, `failed` → `paid`, any of them → `refunded`, and a card's new invoice alone makes a
  failed payment wait again; a mistaken mark is told in the manager's note, never taken back, and a
  manager marks a refund on a paid order alone. A card's is changed only by monobank's word, the owner's
  never: its webhook, the shopper's return and the daily cron each write it by `settle`, one statement
  that asks the table of the row, and only the one that moved it tells Telegram — of money for a
  cancelled order, that it goes back. (adr-20261106-transfer-to-the-store-account,
  adr-20261106-card-payment-on-monobanks-page, adr-20261109-card-reconciliation,
  adr-20261222-card-payment-goes-on-with-the-same-invoice; checked by: `canMovePayment` in the
  `beforeChange` hook `keepPaymentForward`, `movesTo` in `settle`, Vitest in `tests/orders.test.ts` and
  `tests/monobank.test.ts`)
- An order is saved through Payload only as it was read: one changed meanwhile — a card's payment, a
  waybill, a parcel's status — refuses the save with 409, and the manager reloads the page. `keepNewer`
  is the last `beforeChange` hook on `orders`, and every write that goes past Payload sets `updatedAt`,
  by which it tells. (adr-20261222-an-order-is-saved-only-as-it-was-read; checked by: Vitest in
  `tests/orders.test.ts`, which also looks at every `db.updateOne` on `orders` in `src`,
  `tests/e2e/waybill.spec.ts`; any other way to write one: review)
- An order is created only by `placeOrder`, after the form's Zod schema, Turnstile and repricing:
  no role creates one through REST or GraphQL, and no role changes what the shopper sent or the
  snapshot — only the status, the payment status, the manager's note and the waybill's number. An
  admin role reads every order and prints its documents, and a shopper reads only their own, without
  the manager's note and without its documents; nobody
  reads its return token, made in the browser that places it, by which the thank-you page finds the order
  and `placeOrder` one the same form has placed already, so a lost answer never makes two; nobody changes its
  monobank invoice or the page it is paid on, which only staff read, and the page also whoever holds the
  return token while the order is new or confirmed and waits to be paid; only the owner deletes one.
  (adr-20261101-cart-and-checkout, adr-20261103-customer-accounts,
  adr-20261106-transfer-to-the-store-account, adr-20261106-card-payment-on-monobanks-page,
  adr-20261109-waybills-and-prepayment-only-start, adr-20261213-order-documents-printed-from-the-admin;
  checked by: Vitest in `tests/access.test.ts`, `tests/orders.test.ts` and
  `tests/order-documents.test.ts`)
- The store's payment details are read by anyone and changed only by the owner: an account taken
  over must not redirect the money. (adr-20261106-transfer-to-the-store-account; checked by: Vitest
  in `tests/access.test.ts`)
- The site colours are read by anyone and changed only by the owner, and no saved choice leaves a
  text pair of either theme below WCAG AA (4.5 : 1), the theme's text on the shelf, on its shades and
  on the highlight among them. Whatever the global holds, the storefront's `<style>` carries only
  `#rrggbb` values. (adr-20261213-site-colours-from-the-admin; checked by:
  Vitest in `tests/access.test.ts` and `tests/palette.test.ts`, the e2e `tests/e2e/site-colours.spec.ts`)
- A monobank webhook has no effect before its signature is verified: nothing is read before it
  holds. (adr-20261028-monobank-and-cash-on-delivery, adr-20261106-card-payment-on-monobanks-page;
  checked by: Vitest in `tests/monobank.test.ts` with a valid and a forged signature, the e2e tests
  through `tests/e2e/mono-stub.mjs`)
- The daily reconciliation of mono's invoices and the daily tracking of parcels have no effect before
  `CRON_SECRET` holds: nothing is read before it, and with no secret on the server they refuse
  everyone. (adr-20261109-card-reconciliation, adr-20261109-waybills-and-prepayment-only-start;
  checked by: Vitest in `tests/monobank.test.ts` and `tests/waybill.test.ts`, the e2e tests through
  `tests/e2e/mono-stub.mjs` and `tests/e2e/novaposhta-stub.mjs`)
- An order gets one waybill, and only confirmed or shipped, and paid: Nova Poshta is asked only after
  one conditional statement took the order, and a `save` nobody answered keeps it taken, as a waybill
  may exist. (adr-20261109-waybills-and-prepayment-only-start; checked by: `waybillBlock`, `claimOrder`,
  Vitest in `tests/waybill.test.ts`, `tests/e2e/waybill.spec.ts`)
- The checkout takes no cash on delivery: `orderRequest` refuses `cod` from any request.
  (adr-20261109-waybills-and-prepayment-only-start; checked by: Vitest in `tests/orders.test.ts`)
- A card's invoice gives way to a new one only once mono itself says it was refused or expired, and
  an invoice not saved on the order as it was read is never paid. A shopper who left an open invoice
  goes on with that same one. An order nobody confirmed gets no new invoice once it is three days old
  (`CARD_RETRY_WITHIN`), as its prices and stock are no longer checked. (adr-20261109-card-reconciliation,
  adr-20261222-card-payment-goes-on-with-the-same-invoice; checked by: Vitest on `payByCard` in
  `tests/monobank.test.ts`, `tests/e2e/checkout.spec.ts`)
- Paying ahead — a transfer to the store's account, and online card payment — is offered only when
  every order line is in stock, and `placeOrder` refuses it otherwise. (adr-20261028-two-step-launch,
  adr-20261106-transfer-to-the-store-account, adr-20261106-card-payment-on-monobanks-page; checked
  by: Vitest on `canPrepay` and `placeOrder` in `tests/orders.test.ts`, the e2e test with a
  made-to-order line)
- INCI is never generated; every INCI has a recorded source. (adr-20261028-reviewed-ai-content-drafts;
  checked by: a required source field, review)
- A product is visible on the storefront only after a person with an admin role publishes it; an
  import or an AI draft never publishes by itself, nor before a person marks its texts
  «Перевірено». One exception: the developer's brand-site scripts and `photo-white` publish their
  texts and photos on a product already on the storefront; a new product or one not on sale yet still
  waits. (adr-20261028-reviewed-ai-content-drafts, refined by adr-20261029-admin-roles,
  adr-20261030-ai-drafts-and-review, adr-20261212-brand-site-content and
  adr-20261212-photos-on-white; checked by: Vitest on
  `otherEdits` in `tests/brand-sites.test.ts`, and Payload drafts and `access.read` on `products`,
  `requireReview`, Vitest in `tests/content.test.ts`)
- The store always has an owner: nobody changes their own role or deletes themselves.
  (adr-20261029-admin-roles; checked by: Vitest on `src/lib/access.ts`)
- Until the launch every request to the production domain passes the site password, but
  `POST /api/mono/webhook`, which its signature authenticates, `GET /api/mono/reconcile` and
  `GET /api/np/track`, which `CRON_SECRET` does, and `GET /api/photo/v2/…`, a product's public photo
  with the store's mark; a Production build without `SITE_PASSWORD` fails, as
  does one with `MONO_TOKEN` or `NOVA_POSHTA_SENDER_WAREHOUSE` and no `CRON_SECRET`.
  (adr-20261029-site-password, adr-20261106-card-payment-on-monobanks-page,
  adr-20261109-card-reconciliation, adr-20261109-waybills-and-prepayment-only-start,
  adr-20261113-product-photos-marked-when-shown; checked by:
  Vitest on `src/proxy.ts` and `src/lib/env.ts`)
- A Production build with an address of the e2e tests' stubs — `MONO_API_URL`, `GOOGLE_STUB_URL`,
  `NOVA_POSHTA_API_URL` — fails: what answers there is believed when it says that a card paid or who is
  signing in. (task `payment-hardening`; checked by: Vitest on `src/lib/env.ts`)
- A consultation request is created only by `requestConsultation`, after the form's Zod schema
  and Turnstile: no role creates one through REST or GraphQL, and no role changes what the shopper
  sent — only its status. Only an admin role reads a request; only the owner deletes one.
  (adr-20261030-consultation-requests; checked by: Vitest in `tests/access.test.ts` and
  `tests/consultation.test.ts`)
- Once the site password is gone, a Production build without the Turnstile keys fails.
  (adr-20261030-consultation-requests; checked by: Vitest on `src/lib/env.ts`)
- Product texts describe cosmetic effects only; no medical claims. (adr-20261028-reviewed-ai-content-drafts;
  checked by: the wording checklist — the status field's description and the words
  `src/lib/claims.ts` flags in the admin — and the person who marks the texts «Перевірено»; for
  texts the brand-site scripts publish, the words `brand-texts apply` prints before `write`, read
  by the developer, adr-20261212-brand-site-content)
- A published product has a Ukrainian name, whichever locale it was published from.
  (adr-20261028-storefront-languages-uk-en; checked by: the `beforeChange` hook on `products`)
- A session is not staff: a shopper never passes `hasRole`, and no code draws a conclusion from
  `req.user` alone. (adr-20261103-customer-accounts; checked by: Vitest in `tests/access.test.ts`,
  with a shopper who has staff's id, and `tests/e2e/account.spec.ts`)
- No page of another site signs a shopper in: REST's login refuses an `Origin` that is not the store's
  own, or a form there would put a shopper into its author's account, and their order with them.
  (adr-20261103-customer-accounts; checked by: `onlyThroughActions`, Vitest in `tests/access.test.ts`)
- An email is confirmed only by the account's password on the letter's page; opening the link
  changes nothing. The one exception is an account Google creates, on the address Google has just
  said is verified. (adr-20261103-customer-accounts, adr-20261104-google-sign-in; checked by:
  `tests/account.test.ts`, `tests/e2e/account.spec.ts`)
- Google's word opens an account somebody already has only where Google hosts the address
  (`@gmail.com` or `hd`). An account it signed in before is found by `googleId`, never by the
  address, and Google gives only a `customers` session, whoever holds the address among staff.
  (adr-20261104-google-sign-in; checked by: `tests/google.test.ts`, `tests/e2e/account.spec.ts`)
- An order is tied to an account only at checkout, by the session, never by email.
  (adr-20261103-customer-accounts; checked by: Vitest in `tests/orders.test.ts`)
- A phone number is at most one account's, written as `+380…`, and only a confirmed account keeps it:
  an unconfirmed one gives it up to whoever registers or saves it. Nobody proves a number, so it finds
  an account and never shows who someone is. (adr-20261103-phone-sign-in; checked by: the index
  `customers_phone_idx`, `tests/account.test.ts`, `tests/e2e/account.spec.ts`)
- Sign-in by number and a new number in the profile pass Turnstile before anything is looked up, as
  numbers can be walked. Sign-in by number asks only `customers`, never `users`: a stranger's attempts
  at a number never lock staff, and staff's password opens nothing by number.
  (adr-20261103-phone-sign-in; checked by: `tests/account.test.ts`)

## Rules

- A hook that reads a document in another locale calls the Local API without `req`. Given `req`,
  the Local API sets `req.locale` to the locale it reads, and the save that ran the hook then
  writes into that locale — English texts over the Ukrainian ones. (task `english-content`;
  checked by: review)
- A write that sets a localized field inside an array (`actives[].name`) in one locale carries the
  rows' `id`s. Without them Payload replaces the rows, and the other locale's values in them are
  gone; the admin keeps the ids, a script or an API call must send them. (task `product-page`;
  checked by: review)

- A migration that adds a column with a default to a table that has rows sets the default after
  adding the column, unless every existing row should take that value: Payload generates
  `ADD COLUMN … DEFAULT`, which Postgres writes into every existing row. (task `content-drafts`;
  checked by: review)
- A migration's `down()` drops no foreign key after the `DROP TABLE … CASCADE` that already
  removed it: Payload generates `DROP CONSTRAINT` for the `payload_locked_documents_rels` keys
  after the cascade, and the rollback fails on «constraint does not exist». Those lines are
  deleted. (tasks `consultation-request`, `search`; checked by: review)
- A Payload array whose `minRows` must hold is `required` too: Payload checks the row count only
  of a required array, so an empty one passes `minRows` and saves. (task `care-finder`; checked by:
  review)
- Every input from outside — form, webhook, import row, API response — passes the domain's Zod
  schema before use. (spec `sikora-beauty`; checked by: review)
- The storefront reads Payload's Local API with `overrideAccess: false`. The Local API skips access
  control by default, so without it a page would show drafts. Four reads skip it, explicitly, each
  by a token only its holder has. Three go by an order's return token: `getPlacedOrder`, the thank-you
  page's and `placeOrder`'s, which selects the order's number, sum, payment, statuses, day, whether it has
  a monobank invoice and the page that is paid on, and nothing a shopper typed; `payByCard`, which selects
  the sum, the lines, the payment, both statuses, the day, the invoice and the language to make mono's
  invoice; and `checkCard`, which selects only the invoice, to ask mono of it. `waitingLetter`, the
  letter's page's, goes by an account's letter token and selects only the email the letter went to, to
  fill it in. (task `catalog-model`, adr-20261106-transfer-to-the-store-account,
  adr-20261106-card-payment-on-monobanks-page, task `verify-letter-password`; checked by: review, Vitest
  in `tests/payment-details.test.ts`, `tests/monobank.test.ts` and `tests/account.test.ts`)
- Every collection states its own `create`, `update` and `delete` access per role, from
  `src/lib/access.ts`; Payload's default — any logged-in user may do anything — is never relied upon.
  A new collection goes into `src/collections/index.ts`. (adr-20261029-admin-roles; checked by:
  Vitest in `tests/access.test.ts`)
- REST and GraphQL read `media` for staff only, so no reader of the API gets a product's clean
  original past the store's mark. The Local API and a file's own address read it for anyone: Payload
  populates a product's photos with the request's own access. (adr-20261114-media-api-staff-only;
  checked by: Vitest in `tests/access.test.ts`)
- A custom admin view (`admin.components.views`) is open to anyone: Payload sends a visitor
  without admin access to the login only from its own views. The view redirects when
  `permissions.canAccessAdmin` is false and checks the role itself; its endpoints check the role
  again. (adr-20261029-catalog-import; checked by: review)
- Every collection with `versions` declares `readVersions`: Payload's default lets any session read
  them, drafts included, and a shopper has a session. (adr-20261103-customer-accounts; checked by:
  Vitest in `tests/access.test.ts`)
- Payload's own collections (`payload-locked-documents`, `payload-preferences`) are closed in the
  config itself, not in `onInit`: `onInit` changes only the copy of the config that woke the process,
  and GraphQL builds its schema from another. (adr-20261103-customer-accounts; checked by:
  `tests/access.test.ts`, `tests/e2e/account.spec.ts`)
- A GET has no side effect on an account: Chromium's `Critical-CH` restart and mail scanners open a
  link by themselves. The one exception is Google's callback, which does nothing without the state
  cookie its own browser got on leaving for Google, and whose code works once.
  (adr-20261103-customer-accounts, adr-20261104-google-sign-in; checked by:
  `tests/e2e/account.spec.ts`)
- On `users` and `customers` Payload writes a row whole, from a snapshot, so reading and then writing
  is not atomic. A write to one column there is one `payload.db.updateOne` with `atomic: true`, and an
  operation that changes a password or sessions carries a mark in `markAccessWrites`, or
  `src/lib/auth-writes.ts` drops the change. A hold on a row goes in the write, never before Payload's
  reads, which ask the pool for a second client. GraphQL mutations stay off on both, as `req.context`
  is shared by the mutations of one request. (adr-20261103-customer-accounts; checked by:
  `tests/auth-writes.test.ts`, `tests/e2e/account.spec.ts`)
- Nothing inside a Payload transaction waits on an outside service without a timeout: it holds a pool
  client and the row. Payload sends its auth letters inside one, so SMTP has timeouts of seconds.
  (adr-20261103-customer-accounts; checked by: `tests/account.test.ts`)
- UI strings live in `messages/uk.json` and `messages/en.json`, never inline, and both files keep
  the same keys. (adr-20261028-storefront-languages-uk-en; checked by: a key-parity check in CI)
- Content text fields are localized with `uk` as default and fallback; prices, INCI, SKU and images
  are not localized. (adr-20261028-storefront-languages-uk-en; checked by: review)
- UI is mobile-first: an item is done only when it works at 360 px and on desktop, in both locales.
  (spec `sikora-beauty`; checked by: Playwright at both widths)
- A date with its time reads `03.11.2026 20:50` everywhere and in every language: `formatDateTime`
  on the storefront, at Kyiv's time, and `admin.dateFormat` in the admin, at the browser's.
  (developer, 2026-11-03; checked by: `tests/catalog.test.ts`, `tests/e2e/account.spec.ts`)
- Every UI component appears in `/canvas` in every variant and state. `/canvas` is open locally;
  in production it answers 404 to anyone but staff, and it is `noindex`. Its
  component, variant and size names are code identifiers, not UI strings. (spec `sikora-beauty`,
  task `design-direction`; checked by: review)
- `next build` runs in CI without a database, so no page under `(shop)/` is prerendered: its
  layout reads the menu from Payload while the page renders, and a page's own `connection()` does
  not stop the layout. A page the build would prerender exports
  `dynamic = 'force-dynamic'` (the home page, `/brands`, `/canvas`, `/search`, `/favorites`,
  `/cart`, `/cart/thanks`, `/care-finder`, `/blog` — reading
  `searchParams` stops the page, not the layout); a product page, a page by slug and a post return `[]`
  from `generateStaticParams`, so they render on the first visit and stay cached until a save
  revalidates them; a list of the catalog is a `[slug]` route without `generateStaticParams`, so
  the build has none to render. A miss only logs `cannot connect to Postgres` and the build still
  passes, so read the build's log, not its exit code. (tasks `design-direction`, `product-page`,
  `catalog-listing`, `header-home-and-about`, `search`, `favorites`, `cart-and-checkout`,
  `care-finder`, `blog`, adr-20261030-header-menu-and-pages-from-payload; checked by: the log of the
  `build` step in CI's `checks` job, review)
- A page's slug never names a section of the store: `RESERVED_SLUGS` (`src/lib/constants`) lists
  every folder under `(shop)/` and the paths the proxy skips, and the page's slug field refuses
  them. A new section joins the list in the same change, or a page saved earlier under its name
  hides it. (task `header-home-and-about`; checked by: `tests/pages.test.ts`, `tests/proxy.test.ts`)
- No two GraphQL types share a name: a Payload block is named after its slug, so a block whose
  slug is a collection's takes an `interfaceName` (`products` → `ProductsBlock`); a clash breaks
  all of `/api/graphql`, not only the block. (task `header-home-and-about`; checked by:
  `tests/graphql.test.ts`)
- One roadmap item is one task and one pull request, with a Backend and a Frontend section.
  (spec `sikora-beauty`; checked by: review)
- A pull request merges into `master` only with green CI (`.github/workflows/ci.yml`, and
  `accounts.yml` when it runs). (spec
  `sikora-beauty`; checked by: the CI status — not enforced by GitHub on a private repository
  without GitHub Pro)
- A shopper's personal data — name, phone, address, what they wrote — never reaches a log: a
  failed query is logged without its params or the database's detail, which carry the row. Payload's
  logger and Next's `console.error` print an error whole, so `src/lib/server-log.ts` leaves them its
  first line, the database's code and its frames. (tasks `consultation-request`, `cart-and-checkout`,
  `server-logs-params`; checked by: Vitest in `tests/consultation.test.ts`, `tests/orders.test.ts`
  and `tests/server-log.test.ts`, review)
- What leaves for Sentry is a list, not what is taken out of everything else: `keepWhatFailed`
  (`src/lib/sentry.ts`) keeps what failed and where, and nothing that passes no `beforeSend` is sent:
  no breadcrumbs, sessions, tracing or replay. Every server `console.error` but Node's own warnings becomes an event, which is
  one more reason for the rule above. (adr-20261105-errors-in-sentry; checked by:
  `tests/sentry.test.ts`, review)
- Secrets never enter the repository; they live in the host's environment (Vercel during
  development, Coolify in production), in GitHub Actions secrets when a workflow deploys, and in a
  password manager. (adr-20261028-hetzner-coolify-hosting; checked by: gitleaks in CI, review)
- Every merge to `master` is a deploy, so the pull request that changes what the site does also
  updates what the public reads about it: `README.md` (status, what is live, how to run it), the
  docs it touches and, when the summary changes, the repository description. (developer,
  2026-10-28; checked by: review)
- A pull request's description is updated whenever a push changes what the pull request does.
  (developer, 2026-10-28; checked by: review)
- A new check joins `ci.yml` as a step of its own, in the pull request that brings the code it
  checks: in the `checks` job, or in `e2e` when it needs the database. Each check step runs even when
  an earlier one failed (`if: !cancelled()`), so a red run names every check that failed; no third
  job, as each job's minutes are rounded up and paid for on a private repository. (spec
  `sikora-beauty`, developer 2026-12-13; checked by: review) The exception is `tests/e2e/account.spec.ts`,
  two thirds of e2e's tests: it runs in `accounts.yml`, on a pull request only when `paths` names
  what changed, the accounts' own code and the lockfile, and a new file of the accounts joins them.
  The header, the schema, the orders, `payload.config`, `constants` and `validators` stay out by the
  developer's choice: the header and the schema alone would start the run on about half of pull
  requests, which take 16 minutes with it and 5 without (measured on #61). Every push to `master` runs all of
  e2e there, so a break outside `paths` shows after the merge, with its deploy already going:
  accepted behind the site password, to weigh again at the launch. (developer, 2026-11-04; checked
  by: review)
- CI fails on a high or critical advisory (`npm audit --audit-level=high`). One reached through a
  package that pins the vulnerable version is lifted by an entry in `overrides` in `package.json`:
  `dompurify` (pinned at 3.4.8 by `monaco-editor` in `@payloadcms/ui`) and `graphql-scalars`
  (pinned at 1.22.2 by `@payloadcms/graphql`; GHSA-x8rm-f576-gq67). An entry goes once its
  parent ships the fix. (task `deps-audit`; checked by: `npm audit` in CI, review)
- Dependabot's pull request for its `payload` or `next` group is read the week it opens, for the
  release notes flag a security release, and `npm audit` comes late: both projects publish advisories
  in their own repositories, and npm's and GitHub's databases take them a week to three later, or
  longer. On 2026-12-21 neither had one for Payload 3.92.1 or Next 16.4.6, with high ones open for
  both, Payload's since 9 November. (task `security-update`; checked by: review)
- Payload's packages go up together, to one exact version: all but `@payloadcms/translations` require
  that very version of `payload` as a peer. Where npm answers ERESOLVE, their entries leave
  `package-lock.json` first, never `--force`. (task `security-update`; checked by: `npm ci` in CI,
  `translations` by review)
- `sharp` stays at a version Next takes too, so there is one copy: a second one puts two copies of
  libvips in a process. (task `security-update`; checked by: Vitest in `tests/deps.test.ts`)
- Dependency install scripts stay denied (`allowScripts` in `package.json`): the packages that
  have them ship prebuilt binaries as platform packages, and npm skips unlisted scripts anyway.
  Approving one needs the reason in its pull request. (task `build-warnings`; checked by: npm's
  `install-scripts` warning in the CI and Vercel logs, review)
- The Node major changes only by a decision: `engines.node` stays below the next major and
  `.nvmrc` names the same one, so Vercel never moves to a new major by itself. (task
  `build-warnings`; checked by: review)
- Durable artifacts — knowledge, ADRs, specs, code comments, commit messages — are written in
  English. (developer, 2026-10-28; checked by: review)
- Commits and pull requests name only the developer as author; no AI co-author lines.
  (developer, 2026-10-28; checked by: review)
