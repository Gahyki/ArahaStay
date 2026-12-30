# Architecture

ArahaStay is the Araha Stay website: pages, components, copy, payment mocks, email copy and deployment. Everything about bookings (data, rules, guest profiles, the JSON API) comes from the TheHotel library. This page says how the two meet and how a booking moves through the site. The visual system is in [ui.md](ui.md).

| Concern                                                                                     | Lives in                                 |
| ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Properties, rooms, inventory, holds, prices, cancellation, bookings, guest profiles, outbox | TheHotel (`@gahyki/thehotel`)            |
| Pages, components, translations, photos                                                     | `src/app`, `src/components`, `messages/` |
| TheHotel wired into Next.js                                                                 | `src/server/`, `src/app/api/`            |
| Mock payment adapters                                                                       | `src/payments/`                          |
| Email copy and the mail transport                                                           | `src/email/`                             |
| The admin access seam                                                                       | `src/lib/admin-access/`                  |
| Demo data                                                                                   | `src/seed/`                              |

There is no login. Guests book without an account. Finding or cancelling a booking later waits for an auth library; until then only staff cancel (TheHotel's `cancelBooking`). A loyalty program, later, keys on TheHotel's guest profile id.

## TheHotel in this app

- `@gahyki/thehotel` is an npm git dependency pinned to a 64-hex TheHotel commit (`github:Gahyki/TheHotel#<sha>`; npm fetches it from GitHub over HTTPS and builds it with its `prepare` script), with the Prisma 8 packages and `pg` listed beside it (TheHotel's `docs/consuming.md`). Upgrading means moving the pin.
- Prisma 8 has no generated client and no generate step. `prisma.config.ts` is `definePrismaConfig({ orm: thehotelOrmConfig({ connection: process.env.DATABASE_URL }) })` and reads `.env` when the shell has not set the variable. `prisma db push` is gone in Prisma 8 (`CLI.V7_COMMAND`), so `npm run db:push` runs `prisma db update --no-advance-ref` and the first run is `npm install && npm run db:push && npm run seed && npm run dev`.
- `src/server/hotel.ts` builds one `HotelDeps` per process: a `pg` pool of 3 on `DATABASE_URL` (a missing URL is fine during `next build`; the first query fails) passed to `createHotelDb({ pg })` and to Vercel's `attachDatabasePool` (which closes idle connections before Vercel suspends an instance), the system clock and the settings. Only server code imports `src/server/`.
- Settings (`src/server/settings.ts`): on Vercel (`VERCEL` set) `clientIpHeader` is `x-real-ip`, which Vercel sets to the client's address (it overwrites `X-Forwarded-For` and does not forward a client's own; Vercel's `ipAddress()` helper reads `x-real-ip`), and `clientKeySecret` is `HOTEL_CLIENT_KEY_SECRET`, which must then have 32 or more characters or the module throws (so the build and every request fail rather than run without the cap). Locally `clientIpHeader` is `null`, which turns the per-client hold cap off. `HOTEL_HOLD_MINUTES` (integer 1 to 60) shortens holds for the E2E server only. Everything else is TheHotel's default; keep `bookingHorizonDays` at 540 or more, since the demo's stays across 29 February 2028 depend on it.
- Reads happen in Server Components that call TheHotel directly (`listProperties`, `searchProperties`, `getPropertyDetail`, `getPropertyCalendar`, `listReviews`, `getHold`, `getBooking`), so pages arrive rendered with no extra HTTP hop. Writes go from client components to the JSON API, so TheHotel's request rules (JSON bodies only, the client key, public views) cover every one.
- Client components use `import type` for TheHotel; the runtime entries they may import are `/client` (guest validation, error and decline messages, yen and JST formatters, tier labels) and `/dates` (pure date math). `/testing` is for `src/seed/` and `e2e/` only. `src/boundaries.test.ts` fails if app code imports `/testing`, a client file imports another TheHotel entry at runtime or `src/server/`, or `src/payments/` imports `@/` or reaches outside its folder.

## API routes

`src/app/api/hotel/[...path]/route.ts` mounts TheHotel's handler and reacts to its writes through `onChange`:

```ts
const api = createBookingApi({ deps: hotel, payments: paymentsFor, adminGuard, basePath: "/api/hotel", onChange });

async function onChange(event: BookingApiEvent, request: Request) {
  if (event.type === "hold_created") {
    const jar = await cookies();
    jar.set(HOLD_COOKIE, withHoldId(jar.get(HOLD_COOKIE)?.value, event.holdId), holdCookieOptions(request));
  }
  if (event.type === "booking_changed") after(() => settleBooking(event.bookingId));
}
```

- The API is built on the first request, so `next build` never runs it; if it cannot start, the route answers TheHotel's JSON error. `GET /api/hotel/health` has its own route (`createHealthHandler`), which takes precedence over the catch-all.
- `onChange` runs after the write commits and before the response leaves; a throw from it is ignored. `hold_created` adds the hold id to `arahastay_holds` (`src/server/hold-cookie.ts`), an HttpOnly, SameSite=Lax cookie (Secure on HTTPS, 24 hours, the last 5 ids); Next adds a cookie set in a route handler to its response. Only that browser can open the confirmation page of a booking made from those holds (`readHoldIds`).
- `booking_changed` (`POST /bookings`, `POST /bookings/:id/payment`, admin booking actions) schedules `settleBooking(id)` (`src/server/jobs.ts`) with `after()`: `resolvePendingPayments`, then `deliverPendingMessages`, for that booking, so an email the settlement queued goes out in the same pass. Admin Server Actions call `after(() => settleBooking(id))` themselves.
- `after()` is best effort (it shares the route's `maxDuration`, and Next never retries it), so `POST /api/jobs` runs `sweepExpiredHolds`, `resolvePendingPayments` and `deliverPendingMessages` for everything every 15 minutes (see Deployment). One job failing does not stop the others; the answer is 500 if any failed, and logs carry only the error code. The route accepts only `Authorization: Bearer <CRON_SECRET>` (compared in constant time) and refuses every request while `CRON_SECRET` is unset or shorter than 16 characters.
- `src/proxy.ts` skips `/api`, so API calls get no locale redirect; clients add `?locale=<page locale>`.

## The booking flow

Three steps. URLs carry the stay as `?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=N&rooms=N&tier=<tier class>` (`tier` is a minimum `TierKind`, e.g. `suite`). `src/lib/stay-query.ts` reads them (`readStayQuery(searchParams, { now, settings })`, with the server's clock) and writes them (`writeStayQuery`) with TheHotel's `/dates`, so a bad date (2027-02-29, check-out not after check-in, a past date, beyond the horizon, too long) or a bad count comes back as a `FieldIssue` whose `path` is the parameter, and the page shows a translated error on that field instead of results. The site asks for guests, not adults and children: `occupancyOf` sends them to TheHotel as adults.

1. **Dates** (the home page's `#search`, `/search`). The date picker builds its months with `IsoDate` math, never the browser's time zone: today in Asia/Tokyo, the horizon and the 30-night limit come from the server as props. Check-in today is allowed; 29 February exists only in leap years. `/search` calls `searchProperties` and lists properties with the lowest tax-inclusive total for the whole stay.
2. **Room** (`/stays/[slug]`). `getPropertyDetail({ slug }, { stay, occupancy })` gives the tiers (Double King first), room types, amenities, photos and live `offers`; each rate plan shows its tax-inclusive total and its cancellation terms, and room types missing from `offers` show as sold out for those dates. "Only N left" appears only when an offer is `scarce`. Choosing a rate plan sends `POST /api/hotel/holds { ratePlanId, checkIn, checkOut, adults, children, rooms }`; the hold keeps the rooms out of sale for 15 minutes and carries the quote and the policy snapshot. The browser goes on to `/book/[holdId]`.
3. **Guest details and payment** (`/book/[holdId]`). The server reads `getHold`; an expired or used hold shows the expired panel. One page holds the guest form, the review, the payment method (card, Alipay, WeChat Pay, Kakao Pay) and Pay with the total; on phones the bottom bar keeps the total and Pay in reach.
   - Guest form: given and family name in any script, in the locale's usual order; a Latin-script name too when the name is not Latin (`detectNameScript`); email; phone as a country (+81, +82, +86, +886 first, then all others) and number, sent as `phone` and `phoneCountry`. `VALIDATION_FAILED` issues map back to fields by path.
   - Review: the lines of `hold.quote` (room nights, fees, 10% consumption tax) and the total, the policy text `renderPolicyText(hold.policy, locale)`, the free-cancellation deadline and check-in and check-out times, all in JST. `guest.locale` is the page's locale, so the policy text TheHotel stores is the text the guest read.
   - Pay sends `POST /api/hotel/bookings { holdId, guest, payment: { method, token }, acceptTerms: true }`; later tries send `POST /api/hotel/bookings/:id/payment`.

| Result                                  | What the page shows                                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmed`                             | `/book/confirmation/[bookingId]`: reference, stay, room, total with tax, the stored policy text, check-in and check-out in JST, "we have emailed you"                        |
| `action_required`                       | redirect: the browser opens `action.url` (same-site paths only for the mocks; an allowlist of provider origins later). QR: the code, "Open payment page", re-check every 3 s |
| `declined`                              | the reason in the guest's language, attempts left, the hold countdown; any method may be tried again                                                                         |
| `pending` (timeout or provider error)   | "We are confirming your payment; you will not be charged twice", one automatic re-check, then Check again, which resends the same attempt                                    |
| `failed`                                | the reason (attempts used up, hold expired, room lost, provider error); the rooms are released; Search again keeps the stay                                                  |
| network error (no answer)               | Check again repeats `POST /bookings` with the same hold; TheHotel treats it as a retry, never a second booking                                                               |
| `PAYMENT_IN_PROGRESS`                   | "Still processing", then a re-check                                                                                                                                          |
| `HOLD_EXPIRED`, `HOLD_NOT_FOUND`        | the expired panel; Search again (same dates)                                                                                                                                 |
| `PRICE_CHANGED`                         | the new total, and back to step 2                                                                                                                                            |
| `INVENTORY_UNAVAILABLE` (creating hold) | "Someone just booked the last one", and the offers reload                                                                                                                    |
| `HOLD_LIMIT_REACHED`                    | "You already have rooms on hold", with the time until the oldest one ends                                                                                                    |

- The hold countdown runs from `hold.expiresAt` and the server time sent with the page, not the device clock; each payment result carries a new `holdExpiresAt`. Change room releases the hold (`DELETE /api/hotel/holds/:id`). A closed tab needs nothing: an expired hold's rooms are free at once.
- Wallet return: providers send the guest to `/book/return/[bookingId]` with their own query parameters. The page forwards that query unchanged on `POST /api/hotel/bookings/:id/payment` and shows the result as above; `BOOKING_STATE_INVALID` means the booking was settled meanwhile, so it opens the confirmation page.
- The confirmation page shows `toPublicBookingView(getBooking(id))` (no email, phone or requests) only when the booking's hold is in `arahastay_holds`; any other browser gets a "check your email" page.
- API errors show `errorMessage(code, locale)` from TheHotel's `/i18n`; decline reasons are the site's own copy.

## Payments (`src/payments/`)

```
src/payments/
  index.ts        paymentsFor(request | null): PaymentPort, the only import the app uses
  router.ts       picks the adapter by method
  adapters/       card.ts, alipay.ts, wechat-pay.ts, kakao-pay.ts
  ledger.ts       the mock provider's records by idempotency key, never only in process memory
  force.ts        the development force switch
  mock-provider/  the stand-in provider page and its strings in all five languages
```

- Each adapter implements TheHotel's `PaymentPort` (`authorize`, `capture`, `cancelAuthorization`, `refund`, `retrieve`). Every place a real provider would be called has `// TODO: integrate real <provider> call` and returns a realistic mocked result: provider-style references and responses (`pi_mock_…`; `out_trade_no` and `trade_no`; `transaction_id` and `code_url`; `tid` and `pg_token`), integer JPY, 300 to 800 ms of delay. A test checks that every call site has its TODO.
- Card is shaped like a payment intent with manual capture: authorize answers `authorized`, capture `captured`. Its form is a mock element that never asks for or sends a card number, only a mock token; the real provider's element goes where its TODO says.
- Alipay and Kakao Pay answer `action_required` with a redirect, WeChat Pay with a QR code. All point at the mock provider page `/mock-pay/[method]` (same-site paths built from `metadata.bookingId` and the call's locale), which offers Approve and Cancel and returns to `/book/return/[bookingId]` with the decision in the query. `retrieve` then answers `captured`, or `declined` with `wallet_cancelled`.
- The ledger makes a repeated key return the original result on every server instance. Vercel runs many instances that share no memory, so no mock outcome may live only in process memory: derive it from the request or the provider reference (`retrieve` gets the attempt's `providerReference`, `method`, `amountYen` and stored `providerReturn` from TheHotel), or read the payment attempt TheHotel stored. Real providers keep their own records.
- Force switch: `?mockPayment=<outcome>` on the booking page (the page sends it on as the `x-mock-payment` header) or that header on an API call sets the next authorize's outcome: `success`, `decline` or `decline:<code>`, `timeout`, `charged_then_timeout` (the charge happened but the reply timed out, so a later `retrieve` on any instance must still report it), `error` (retryable), `fatal`, `action` (card asks for 3-D Secure). It works only when `MOCK_PAYMENT_CONTROLS=1`; otherwise it is ignored. It is never tied to `NODE_ENV`, and deployments never set it.
- The folder imports only `@gahyki/thehotel/payments`, React and Next, never `@/`, so it can be lifted into its own library. `src/app/[locale]/mock-pay/` only mounts its page.

## Email (`src/email/`)

- TheHotel queues a confirmation or cancellation message in the same transaction as the booking change. `deliverPendingMessages({ ...hotel, render, transport })` sends them, from `settleBooking` and the schedule.
- `renderBookingEmail(message)` writes the subject, plain text and HTML in `message.locale` from `messages/<locale>/email.json` (loaded only here, never sent to browsers): the stored policy text, prices through `src/lib/price.ts`, dates and times in JST. HTML is rendered with React, so guest names are escaped.
- `MAIL_TRANSPORT`: `file` (the local default) writes each email as `.txt`, `.html` and `.json` into `MAIL_DIR` (default `arahastay-mail` in the OS temp directory); `log` (deployments) logs only kind, locale and reference, never an address or a body. The send call carries `// TODO: integrate real email provider`.

## Admin (`/[locale]/admin`)

- Bookings (filters; detail with payment attempts; cancel with the fee and refund preview; check-in, check-out, no-show) and the inventory calendar (rooms and stop-sell per night, set for a date range). Server Components and Server Actions call TheHotel's admin services directly.
- Every page and every action first runs `requireAdmin(adminGuard, { headers: await headers() })`. A refused request gets the 404 page; admin pages are `noindex`. TheHotel's admin services need the `VerifiedAdmin` it returns, so an unguarded call does not compile.
- `adminGuard` (`src/lib/admin-access/guard.ts`) is the one seam where real authentication plugs in later. Today it returns "Local admin" only when all of these hold, and refuses otherwise:
  - `ADMIN_LOCAL_ACCESS=1`;
  - `VERCEL` is unset (Vercel sets it on deployments while system environment variables are exposed, so the guard never relies on it alone);
  - `HOST` is `127.0.0.1` or `::1` (so `HOST=127.0.0.1 ADMIN_LOCAL_ACCESS=1 npm run dev`);
  - the `Host` header is `127.0.0.1:<PORT>` or `localhost:<PORT>`, which also defeats DNS rebinding.
- `requireAdmin` has already refused cross-site requests (`Sec-Fetch-Site`). On a deployment every admin request is refused.

## Demo data (`src/seed/`)

`npm run seed` (`node src/seed/index.ts`: Node 24 runs TypeScript itself, so seed files import each other with `.ts` extensions) fills an empty database (it refuses otherwise) with TheHotel's fixture builders (`buildPropertyFixture`, `insertPropertyFixture`, `insertAmenities`, `insertPropertyContent`, `insertInventory`, then `insertBookingFixture` priced by `quoteRatePlan`, then `findInventoryDrift` must be empty), relative to today in Asia/Tokyo or `SEED_TODAY=YYYY-MM-DD`. `buildSeed(today)` (`build.ts`) is the whole seed as plain data, the same for the same day; `writeSeed` (`write.ts`) writes it. Copy is original and in all five languages; photos are the site's placeholders, with the alt text of `messages/<locale>/photos.json`; addresses use block number 0, which no real address has.

| Property            | Region / area       | Tiers, best first                                     | Cancellation                                                 |
| ------------------- | ------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| Near Araha Beach    | okinawa / chatan    | Double King, Family Suite, Deluxe Twin, Standard Twin | free until 48 h, 50% until 24 h, then 100%                   |
| By American Village | okinawa / chatan    | Double King, Junior Suite, Superior Double            | free until 7 days, 30% until 72 h, 50% until 24 h, then 100% |
| Miyakojima          | miyako / miyakojima | Double King, Deluxe Double, Standard Twin             | free until 72 h, then 100%                                   |

- Every room type has a flexible and a non-refundable plan (10% less), and every stay a cleaning fee and 10% consumption tax. Each night has 2 Double King rooms and 3 of every other type, from today (same-day booking) through the last night a stay starting at the horizon can use (`bookingHorizonDays` + `maxStayNights`), which takes in the next 29 February (`nextLeapDay(today)`) while it is inside the horizon: 2028-02-29 from today.
- Amenities use `AmenityIcon` names as their icons. Nearby places (supermarkets, beaches, American Village, the airports) have walking or driving minutes and a `kind` of `beach`, `supermarket`, `shopping` or `airport`.
- Fully booked nights, made of confirmed booking fixtures so admin lists them: the Araha Beach Double King on 29 February 2028 (its other tiers and the other properties stay open, so 27 February to 1 March 2028 is bookable), and every room of the American Village property tonight. The others arrive between tomorrow and three weeks out; together the guests come from Taiwan, China, Hong Kong, Korea, Japan, the US and Australia, pay with all four methods, and one has booked twice.
- `src/seed/plan.ts` gives every date the seed books or reserves as a pure function of today, `seedPlan(seedToday())`, for the seed and the E2E tests:
  - `today`, `leapDay`, `leapStay` and `soldOut`, as above;
  - `oneLeft`: a night with one Araha Beach Double King left ("Only 1 left"), which no test books;
  - `lastRoom`: 8 one-night stays on which Araha Beach has a single Double King room, one per last-room race;
  - `open`: 64 one-night stays with nothing booked at any property, one per test that holds or books, so parallel tests never share rooms.

  These nights start 100 days out and skip the three nights either side of 29 February. A test that needs another kind of date gets it added here.
- 15 SAMPLE reviews (`source: 'sample'`) in all five languages, from guests from Taiwan, China, Korea, Japan and elsewhere. While a sample review counts (`includesSamples`), ratings say "sample reviews", never "verified". Replace them with real, verified reviews before launch.
- Fixture guests use `example.com` addresses; booking references run from `SEED000001`.

## Deployment: Vercel Hobby and Neon Free

- Vercel runs `next build` with Node 24.x. The build needs no database, and every page renders per request (the CSP nonce).
- Neon: production uses the project's main branch, preview deployments a second branch. `DATABASE_URL` is Neon's pooled connection string. Free computes suspend after 5 minutes idle and that cannot be turned off, so the first request after a quiet spell is slower; storage is 1 GB per branch.
- Migrations never run in the Vercel build, because a preview build would change production. Before deploying a TheHotel pin that adds migrations, run `npm run db:migrate`, then `npm run db:verify`, against that branch from a trusted machine. Run `npm run seed` once per new database.
- Jobs: `vercel.json` declares a Vercel Schedule (`schedules.hotel-jobs`, beta on all plans) with a path target: `POST /api/jobs` on `*/15 * * * *`. On Hobby the jitter window is always 15 minutes and a cron schedule may run at most every 15 minutes, so this is the most frequent schedule Hobby accepts; a run starts somewhere within its 15-minute window. Path requests carry `Authorization: Bearer <CRON_SECRET>` (the value from the current deployment's environment) and an empty body. Vercel does not retry a path run. Legacy Cron Jobs (`crons`) on Hobby may run only once a day (a more frequent expression fails the deployment), so they are not used. If Schedules become unavailable, the fallback is a daily cron plus `after()`, and an email whose `after()` work was lost waits up to a day.
- Region: Neon has no Tokyo region; its Asia-Pacific regions are Singapore (`aws-ap-southeast-1`) and Sydney (`aws-ap-southeast-2`). Create the Neon project in Singapore and keep functions next to it: `vercel.json` sets `"regions": ["sin1"]` (Hobby allows one function region of its choosing). A request usually makes several sequential database round trips, so functions in Tokyo (`hnd1`) with the database in Singapore would pay the Tokyo–Singapore latency on every query; with both in Singapore, guests in Japan, Korea, Taiwan and China pay it once per request.
- Keep "Enable access to System Environment Variables" on in the project settings: `VERCEL` (set at build and runtime only while it is on) switches on the client IP header and the hold cap.
- Environment (Production and Preview): `DATABASE_URL`, `HOTEL_CLIENT_KEY_SECRET` (32 or more random characters; without it the build fails), `CRON_SECRET` (16 or more random characters, no spaces or newlines), `MAIL_TRANSPORT=log`, `MAIL_FROM`, and optionally `MAP_TILE_URL` and `MAP_TILE_ATTRIBUTION`. Never set `MOCK_PAYMENT_CONTROLS`, `ADMIN_LOCAL_ACCESS` or `HOTEL_HOLD_MINUTES` there.

## Tests

- Vitest covers pure modules and view models; `*.db.test.ts` need `TEST_DATABASE_URL`, fail when `CI=true` and skip with a message locally.
- Playwright runs on desktop and phone against `npm run start` with a freshly migrated and seeded database (`DATABASE_URL` from the environment); `playwright.config.ts` starts it with `MOCK_PAYMENT_CONTROLS=1`, `HOTEL_HOLD_MINUTES=1`, `MAIL_TRANSPORT=file` and `MAIL_DIR` set to `e2eMailDir` (exported; `E2E_MAIL_DIR`, default `arahastay-e2e-mail` in the OS temp directory). Admin specs need a server that also has `HOST=127.0.0.1 ADMIN_LOCAL_ACCESS=1`; that second server is not configured yet. `e2e/support/` holds the shared helpers (the seed plan, the mail reader, the force switch).
- CI starts Postgres 17 on the runner's loopback with a password made for the run, migrates a template database for `TEST_DATABASE_URL` before `npm test`, and migrates, verifies and seeds the app database before Playwright.

| Required by the spec               | Covered by                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 29 February, stays across February | TheHotel's date tests; the date picker's month tests; E2E books 27 February to 1 March 2028 and rejects 2027-02-29 |
| Same-day booking                   | E2E books tonight                                                                                                  |
| Check-out before check-in          | stay query tests; E2E with reversed dates in the URL                                                               |
| Last room race                     | TheHotel's database tests; E2E with two browsers on a one-room night                                               |
| Cancellation window in JST         | TheHotel's cancellation tests; E2E reads the JST deadline on the review and the admin preview                      |
| Five languages, no broken CJK      | the smoke test; the booking flow and the confirmation email in every locale                                        |
| Hold expiry                        | E2E with one-minute holds                                                                                          |
| Mocked success, decline, timeout   | adapter tests; E2E through the force switch                                                                        |
| Mobile bottom bar, three steps     | E2E on the phone project                                                                                           |

## Seams between parts

- `src/lib/stay-query.ts`: `readStayQuery`, `writeStayQuery` and `occupancyOf`, between the URL's `checkIn`, `checkOut`, `guests`, `rooms` and `tier` and TheHotel's `Stay`, `Occupancy` and `minTier`.
- `src/lib/map-tiles.ts`: `mapTiles()` gives `LocationMap` the tile URL and attribution (from `MAP_TILE_URL` and `MAP_TILE_ATTRIBUTION`, OpenStreetMap by default); the CSP's `img-src` follows the same URL. Leaflet must load lazily, never on first paint.
- `src/server/hotel.ts`: `hotel`, the `HotelDeps` for Server Components and Server Actions. `src/server/jobs.ts`: `settleBooking(id)` for admin Server Actions. `src/server/hold-cookie.ts`: `HOLD_COOKIE` and `readHoldIds` for the confirmation page.
- `src/components/search/`: `SearchForm` (props `action`, `defaults`, `today`, `horizonDays`, `maxNights`, `closedDates?`); `src/components/reviews/`: `RatingBadge`, `ReviewList`; `src/components/location/`: `LocationMap` (always with a plain list of places and travel times, as map tiles may be slow or unreachable for some guests). The property page leaves slots for them.
- `src/components/booking/`: `StepIndicator`.
- `src/payments`: `paymentsFor`. `src/email`: `renderBookingEmail`, `mailTransport`. `src/lib/admin-access`: `adminGuard`. Until their owners fill them in, each answers fail-closed (every payment call a non-retryable error, every send an error, every admin request refused).
