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

## The three rules

TheHotel implements them ([its architecture notes](https://github.com/Gahyki/TheHotel/blob/main/docs/architecture.md)); the site keeps to them:

- **Leap years.** Dates are `IsoDate` strings checked against the real calendar, and stay arithmetic works on day numbers, never on `Date` objects in a local zone: 29 February exists only in leap years and a stay across February lists exactly the nights that exist. The site parses every URL date with TheHotel's `/dates` (`readStayQuery`), so 2027-02-29 is refused on its field before any query, and the date picker builds its months with the same math.
- **Cancellation windows in JST.** At booking, the property's check-in time on the check-in date in Asia/Tokyo becomes one stored instant in the booking's policy snapshot, with the windows and the text the guest read. Every fee and deadline is measured from that instant, so neither the guest's nor the server's zone matters; the site only formats the stored deadlines in JST and passes the page's locale so the stored text is in the guest's language.
- **Inventory locking.** One row per room type and night. Every write locks the hold, then the stay's nights in date order, frees expired holds on them and only then allocates; a database check refuses more rooms than exist. The site creates holds only through `POST /api/hotel/holds`, never by writing inventory, so two guests racing for the last room get one hold and one `INVENTORY_UNAVAILABLE`.

The conversion-oriented UI patterns are in [ui.md](ui.md#conversion-patterns).

## TheHotel in this app

- `@gahyki/thehotel` is an npm git dependency pinned to a 64-hex TheHotel commit (`github:Gahyki/TheHotel#<sha>`; npm fetches it from GitHub over HTTPS and builds it with its `prepare` script), with the Prisma 8 packages and `pg` listed beside it (TheHotel's `docs/consuming.md`). Upgrading means moving the pin.
- Prisma 8 has no generated client and no generate step. `prisma.config.ts` is `definePrismaConfig({ orm: thehotelOrmConfig({ connection: process.env.DATABASE_URL }) })` and reads `.env` when the shell has not set the variable. `prisma db push` is gone in Prisma 8 (`CLI.V7_COMMAND`), so `npm run db:push` runs `prisma db update --no-advance-ref` and the first run is `npm install && npm run db:push && npm run seed && npm run dev`.
- `src/server/hotel.ts` builds one `HotelDeps` per process: a `pg` pool of 3 on `DATABASE_URL` (a missing URL is fine during `next build`; the first query fails) passed to `createHotelDb({ pg })` and to Vercel's `attachDatabasePool` (which closes idle connections before Vercel suspends an instance), the system clock and the settings. Only server code imports `src/server/`.
- Settings (`src/server/settings.ts`): on Vercel (`VERCEL` set) `clientIpHeader` is `x-real-ip`, which Vercel sets to the client's address (it overwrites `X-Forwarded-For` and does not forward a client's own; Vercel's `ipAddress()` helper reads `x-real-ip`), and `clientKeySecret` is `HOTEL_CLIENT_KEY_SECRET`, which must then have 32 or more characters or the module throws (so the build and every request fail rather than run without the cap). Locally `clientIpHeader` is `null`, which turns the per-client hold cap off. `HOTEL_HOLD_MINUTES` (integer 1 to 60) shortens holds for the E2E server only; with `VERCEL` set it is ignored. Everything else is TheHotel's default; keep `bookingHorizonDays` at 540 or more, since the demo's stays across 29 February 2028 depend on it.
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

- The API is built on the first request, so `next build` never runs it; if it cannot start, the route answers TheHotel's JSON error. `GET /api/hotel/health` has its own route (`createHealthHandler`), which takes precedence over the catch-all and adds `holdCap` (whether the per-client hold cap is on, which needs `VERCEL` on a deployment).
- Before TheHotel, the route answers two requests itself (`src/server/booking-answers.ts`, `src/server/hold-reuse.ts`):
  - `POST /bookings/:id/payment` without `payment` (a re-check, a QR poll, a provider's return) for a pending booking whose last attempt was declined: the declined answer, read from the booking. TheHotel would start a new attempt with the last method and no token, so only the guest's Pay (with `payment`) may do that.
  - `POST /holds` for exactly a stay, plan and party this browser already holds (an active hold in `arahastay_holds`): that hold (200), so Back from step 3 and Book again goes on with it instead of meeting its own hold as "someone just booked it". `/book/[holdId]` without `?booking=` then finds the hold's booking for the browser that holds it.
- Answers of `POST /bookings` and `POST /bookings/:id/payment` name the guest and give the reference only to the browser whose `arahastay_holds` has the booking's hold: anyone else gets the booking without `guest` and `reference`, as the pages' own answers (`pendingAnswer`) always are. A booking id is in the confirmation URL and in the WeChat Pay QR code; the page and the API keep the same promise.
- A 5xx answer logs `booking API <method> <route> answered <status>` (ids replaced by `:id`; never a body): TheHotel logs nothing itself.
- `onChange` runs after the write commits and before the response leaves; a throw from it is ignored. `hold_created` adds the hold id to `arahastay_holds` (`src/server/hold-cookie.ts`), an HttpOnly, SameSite=Lax cookie (Secure on HTTPS, 24 hours, the last 5 ids); Next adds a cookie set in a route handler to its response. Only that browser can open the confirmation page of a booking made from those holds (`readHoldIds`).
- `booking_changed` (`POST /bookings`, `POST /bookings/:id/payment`, admin booking actions) schedules `settleBooking(id)` (`src/server/jobs.ts`) with `after()`: `resolvePendingPayments`, then `deliverPendingMessages`, for that booking, so an email the settlement queued goes out in the same pass. Admin Server Actions call `after(() => settleBooking(id))` themselves.
- `after()` is best effort (it shares the route's `maxDuration`, and Next never retries it), so `POST /api/jobs` runs `sweepExpiredHolds`, `resolvePendingPayments` and `deliverPendingMessages` for everything every 15 minutes (see Deployment). One job failing does not stop the others; the answer is 500 if any failed, and logs carry only the error code. The route accepts only `Authorization: Bearer <CRON_SECRET>` (compared in constant time) and refuses every request while `CRON_SECRET` is unset or shorter than 16 characters.
- `src/proxy.ts` skips `/api`, so API calls get no locale redirect; clients add `?locale=<page locale>`.

## The booking flow

Three steps; each page shows `StepIndicator` at its step. The header's and the phone bar's "Book direct" (`BookDirectLink`) open `/search` with whatever stay the current URL carries; on a property page they go to its `#rooms`, and the search itself and the booking steps leave them out. URLs carry the stay as `?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD&guests=N&rooms=N&tier=<tier class>` (`tier` is a minimum `TierKind`, e.g. `suite`). `src/lib/stay-query.ts` reads them (`readStayQuery(searchParams, { now, settings })`, with the server's clock) and writes them (`writeStayQuery`) with TheHotel's `/dates`, so a bad date (2027-02-29, check-out not after check-in, a past date, beyond the horizon, too long) or a bad count comes back as a `FieldIssue` whose `path` is the parameter, and the page shows a translated error on that field instead of results. The site asks for guests, not adults and children: `occupancyOf` sends them to TheHotel as adults. `stayHref(path, query)` builds every link that carries a stay (search results to a property, Search again, Change room); `param` and `firstParam` read single query values everywhere, and `src/lib/ids.ts` `isId` checks every id from a URL or cookie before it is looked up.

1. **Dates** (the home page's `#search`, `/search`). The date picker builds its months with `IsoDate` math, never the browser's time zone: today in Asia/Tokyo, the horizon and the 30-night limit come from the server as props. Check-in today is allowed; 29 February exists only in leap years. `/search` also takes `region=<region code>` (`readSearch` in `src/components/search/query.ts`), calls `searchProperties` and lists properties with the lowest tax-inclusive total for the whole stay, a tier summary (Double King first) and "Only N left" where an offer is `scarce`; properties with nothing free are listed as full.
2. **Room** (`/stays/[slug]`). The `#dates` panel holds `SearchForm` (no tier field) to change the stay in place; reviews (`listReviews`, order `top`) stream in after the rooms, and `LocationMap` shows the property's nearby places. `getPropertyDetail({ slug }, { stay, occupancy })` gives the tiers (Double King first), room types, amenities, photos and live `offers`; each rate plan shows its tax-inclusive total and its cancellation terms, and room types missing from `offers` show as sold out for those dates, or as too small when the guests do not fit (`maxGuests` per room). "Only N left" appears only when an offer is `scarce`. Choosing a rate plan sends `POST /api/hotel/holds { ratePlanId, checkIn, checkOut, adults, children, rooms }`; the hold keeps the rooms out of sale for 15 minutes and carries the quote and the policy snapshot. The browser goes on to `/book/[holdId]`.
3. **Guest details and payment** (`/book/[holdId]`). The server reads `getHold`; an expired hold shows the expired panel and a used one says the stay is already booked (check your email). `?booking=<id>` (from the wallet return page) opens only the payment step for that hold's pending booking. One page holds the guest form, the review, the payment method (card, Alipay, WeChat Pay, Kakao Pay) and Pay with the total; on phones the bottom bar keeps the total and Pay in reach.
   - Guest form (kept in the tab's `sessionStorage` until it is sent, so a language switch does not empty it; consents are not kept): given and family name in any script, in the locale's usual order; a Latin-script name too when the name is not Latin (`detectNameScript`); email; phone as a country (+81, +82, +86, +886 first, then all others) and number, sent as `phone` and `phoneCountry`. `VALIDATION_FAILED` issues map back to fields by path.
   - Review: the lines of `hold.quote` (room nights, fees, 10% consumption tax) and the total, the policy text `renderPolicyText(hold.policy, locale)`, the free-cancellation deadline and check-in and check-out times, all in JST. `guest.locale` is the page's locale, so the policy text TheHotel stores is the text the guest read.
   - Pay sends `POST /api/hotel/bookings { holdId, guest, payment: { method, token }, acceptTerms: true }`; later tries send `POST /api/hotel/bookings/:id/payment`.

| Result                                  | What the page shows                                                                                                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmed`                             | `/book/confirmation/[bookingId]`: reference, stay, room, total with tax, the stored policy text, check-in and check-out in JST, "we have emailed you"                                                   |
| `action_required`                       | redirect: the browser opens `action.url` (same-site paths only for the mocks; an allowlist of provider origins later). QR: the code, "Open payment page" (on phones in the bar too), re-check every 3 s |
| `declined`                              | the reason in the guest's language, attempts left, the hold countdown; any method may be tried again                                                                                                    |
| `pending` (timeout or provider error)   | "We are confirming your payment; you will not be charged twice", Check again (resends the same attempt) and one automatic re-check after 3 s; after() often settles it first                            |
| `failed`                                | the reason (attempts used up, hold expired, room lost, provider error); the rooms are released; Search again keeps the stay                                                                             |
| network error (no answer)               | Check again repeats `POST /bookings` with the same hold; TheHotel treats it as a retry, never a second booking                                                                                          |
| `PAYMENT_IN_PROGRESS`                   | "Still processing", then a re-check                                                                                                                                                                     |
| `HOLD_EXPIRED`, `HOLD_NOT_FOUND`        | the expired panel; Search again (same dates)                                                                                                                                                            |
| `PRICE_CHANGED`                         | the new total, and back to step 2                                                                                                                                                                       |
| `INVENTORY_UNAVAILABLE` (creating hold) | "Someone just booked the last one", and the offers reload                                                                                                                                               |
| `HOLD_LIMIT_REACHED` (creating hold)    | "Up to N bookings can be in progress at a time" (N from `details.maxActiveHoldsPerClient`) and how long a hold lasts; the error does not say when the oldest ends                                       |

- The hold countdown runs from `hold.expiresAt` and the server time sent with the page, not the device clock; each payment result carries a new `holdExpiresAt`. Change room releases the hold (`DELETE /api/hotel/holds/:id`). A closed tab needs nothing: an expired hold's rooms are free at once.
- Wallet return: providers send the guest to `/book/return/[bookingId]` with their own query parameters. The page forwards that query unchanged on `POST /api/hotel/bookings/:id/payment` and shows the result as above; `BOOKING_STATE_INVALID` means the booking was settled meanwhile, so it opens the confirmation page. It then drops the query from the address, so a reload asks the server instead: the browser holding the hold (`arahastay_holds`) goes to the confirmation, back to `/book/[holdId]?booking=<id>` to pay, or sees why it failed; any other browser gets the "check your email" page.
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
- Alipay and Kakao Pay answer `action_required` with a redirect, WeChat Pay with a QR code. All point at the mock provider page `/mock-pay/[method]` (same-site paths with no locale, built from the booking in the idempotency key, so the guest's call and the background resolver give the same path and TheHotel never rewrites the action it stored; the proxy adds the guest's language, from the locale cookie of the last page they opened, else Accept-Language), which offers Approve and Cancel and returns to `/book/return/[bookingId]` with the provider's own query (`out_trade_no`, `trade_no` and `sign`; `out_trade_no`, `transaction_id` and `trade_state`; `pg_token`; `payment_intent` and `redirect_status`). `retrieve` then answers `captured` (a card after 3-D Secure: `authorized`), or `declined` with `wallet_cancelled` (card: `authentication_required`); a query that does not match the session and amount changes nothing.
- The ledger makes a repeated key return the original result on every server instance. Vercel runs many instances that share no memory, so no mock outcome lives only in process memory: references and results are derived from the idempotency key, the provider reference and the `providerReturn` TheHotel stores on the attempt (`retrieve` gets the attempt's `providerReference`, `method`, `amountYen` and stored `providerReturn`). Only a forced outcome is written down: one file per key under `arahastay-mock-payments` in the OS temp directory, first writer wins, so every process on the machine agrees. Real providers keep their own records.
- Capture, refund and cancel carry no method, so the router sends them to the adapter whose reference it is (`pi_mock_`/`re_mock_`, `ASALI…`, `ASWXP…`, `T` + 19 digits); the seed's `fixture_<n>` references are settled like a card, so staff can cancel seeded stays. `retrieve` of a capture, refund or cancel that never answered is `null`, so TheHotel sends the same key again.
- Force switch: `?mockPayment=<outcome>` on the booking page (the page sends it on as the `x-mock-payment` header) or that header on an API call sets the next authorize's outcome: `success` (a wallet then skips its page), `decline` or `decline:<code>` (a wallet declines when the guest approves on its page, as a wallet does), `timeout`, `charged_then_timeout` (the provider processed the request but the reply timed out, so a later `retrieve` on any instance must still report it: a card's charge, a wallet's open order), `error` (retryable), `fatal`, `action` (card asks for 3-D Secure). A forced outcome applies the first time the provider sees the attempt's key and is replayed after that; a forced `timeout` or `error` was never processed, so sending the same key again (Check again, or the resolver) processes it normally, and a new attempt is forced only if its request carries the switch again. It works only when `MOCK_PAYMENT_CONTROLS=1` and `VERCEL` is unset; otherwise it is ignored. It is never tied to `NODE_ENV`, and deployments never set it.
- The folder imports only `@gahyki/thehotel/payments`, React and Node built-ins (`node:crypto`, `node:fs`), never `@/`, so it can be lifted into its own library (`src/payments/source.test.ts` checks it). `src/app/[locale]/mock-pay/` only mounts its page.

## Email (`src/email/`)

- TheHotel queues a confirmation or cancellation message in the same transaction as the booking change. `deliverPendingMessages({ ...hotel, render, transport })` sends them, from `settleBooking` and the schedule.
- `renderBookingEmail(message)` writes the subject, plain text and HTML in `message.locale` from `messages/<locale>/email.json` (loaded only here, never sent to browsers): the stored policy text, prices through `src/lib/price.ts`, dates and times in JST. The HTML is written as React elements and serialized by `src/email/html.ts`, because `react-dom/server` is not available in Next's server-components layer, where route handlers, Server Actions and `after()` run; it escapes every text and attribute, so guest names are escaped, and a test checks it gives exactly what `renderToStaticMarkup` gives.
- `MAIL_TRANSPORT`: `file` (the local default) writes each email as `.txt`, `.html` and `.json` into `MAIL_DIR` (default `arahastay-mail` in the OS temp directory; a new directory gets mode 0700 and each file 0600, and a directory another user owns, or a link, is refused); `log` (deployments, and the default when `VERCEL` is set) sends nothing and logs `email not sent (no mail provider)` with kind, locale and reference, never an address or a body; TheHotel still marks the message sent. With it (`sendsEmail()`), the confirmation, check-email and "already booked" pages say the demo sends no emails instead of "we have emailed you". The send call carries `// TODO: integrate real email provider`.

## Admin (`/[locale]/admin`)

- Bookings (filters; detail with payment attempts; cancel with the fee and refund preview; check-in, check-out, no-show) and the inventory calendar (rooms and stop-sell per night, set for a date range). Server Components and Server Actions call TheHotel's admin services directly.
- Cancel sends the previewed fee and refund with the form; the action cancels only when `previewCancellation` still gives them, else staff get the new preview (a 48 h or 24 h window may have passed). Check-in shows from the check-in date and no-show from the day after it (Asia/Tokyo), the days TheHotel allows them; before that the page says when.
- Setting rooms for every room type of a property first reads each room type's calendar and, when a night has more rooms held or booked than the new total, refuses before any write (each `setInventory` call is its own transaction). A hold placed in between can still refuse a later room type; the notice then names the room types already saved.
- Refusals that TheHotel's guest-facing text would misdescribe have admin copy of their own (`admin.json`): a payment still settling, a last night before the first, more than 731 nights, a total outside 0 to 10,000, a night below its rooms in use.
- Every page and every action first runs `requireAdmin(adminGuard, { headers: await headers() })`. A refused request gets the 404 page; admin pages are `noindex`. TheHotel's admin services need the `VerifiedAdmin` it returns, so an unguarded call does not compile.
- `adminGuard` (`src/lib/admin-access/guard.ts`) is the one seam where real authentication plugs in later. Today it returns "Local admin" only when all of these hold, and refuses otherwise:
  - `ADMIN_LOCAL_ACCESS=1`;
  - `VERCEL` is unset (Vercel sets it on deployments while system environment variables are exposed, so the guard never relies on it alone);
  - the server was started with `-H 127.0.0.1` (the npm scripts' default, so `ADMIN_LOCAL_ACCESS=1 npm run dev`). The guard reads the address Next bound, never `HOST`, which `.env` could set whatever `-H` was: once it listens, Next sets `PORT` to its port and `__NEXT_PRIVATE_ORIGIN` to `http://<-H>:<port>`, which reads `localhost` without `-H` (every interface), with `-H 0.0.0.0` or with `-H localhost`, and `[::1]` with `-H ::` (every interface), so every other `-H` stays closed. Another `-H` (for example to try a real phone) is not supported with the opt-in;
  - the `Host` header is `127.0.0.1:<PORT>`, `localhost:<PORT>` or `[::1]:<PORT>`, which also defeats DNS rebinding. An `ssh -L` preview must forward the same port number (`ssh -L 3000:127.0.0.1:3000`), since the browser's `Host` header carries the local port.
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
  - `lastRoom`: 10 one-night stays on which Araha Beach has a single Double King room, one per last-room test;
  - `open`: 64 one-night stays with nothing booked at any property, one per test that holds or books, so parallel tests never share rooms.

  These nights start 100 days out and skip the three nights either side of 29 February. A test that needs another kind of date gets it added here.
- 15 SAMPLE reviews (`source: 'sample'`) in all five languages, from guests from Taiwan, China, Korea, Japan and elsewhere. While a sample review counts (`includesSamples`), ratings say "sample reviews", never "verified". Replace them with real, verified reviews before launch.
- Fixture guests use `example.com` addresses; booking references run from `SEED000001`.

## Deployment: Vercel Hobby and Neon Free

[deploy.md](deploy.md) has the steps and the sources. The decisions behind them:

- Vercel runs `next build` with Node 24.x (`engines.node`). The build needs no database, and every page renders per request (the CSP nonce).
- Neon: Production uses the project's `main` branch, Preview a `preview` branch made while `main` was empty. `DATABASE_URL` is the pooled string; migrations and the seed use the direct one, from a trusted machine, never in the Vercel build (a Preview build would otherwise change the database it points at).
- Region: Neon has no Tokyo region, so the database is in Singapore (`aws-ap-southeast-1`). `vercel.json` runs functions in Tokyo (`"regions": ["hnd1"]`; Hobby runs functions in one region), as the owner decided. A request makes several sequential database round trips, each crossing Tokyo–Singapore; `"sin1"` would cross once per request instead, so measure both before changing it.
- Jobs: `after()` settles each booking right after its response; the Vercel Schedule `hotel-jobs` (`POST /api/jobs` every 15 minutes, the most Hobby allows) catches anything `after()` lost. Legacy Cron Jobs would run only once a day on Hobby.
- `VERCEL` (set only while "Enable access to System Environment Variables" is on) switches on the client IP header and the hold cap, and switches off admin, the payment force switch and short holds.
- `.vercelignore` keeps `.env` files out of a `vercel deploy` from a local clone: Vercel's Git integration has no documented support for SHA-256 repositories, which this one is.

## Tests

- Vitest covers pure modules and view models; `*.db.test.ts` need `TEST_DATABASE_URL`, fail when `CI=true` and skip with a message locally.
- Playwright runs on desktop (Desktop Chrome) and phone (Pixel 7) against `npm run start` with a freshly migrated and seeded database (`DATABASE_URL` from the environment). `playwright.config.ts` starts three servers, all with `MOCK_PAYMENT_CONTROLS=1` and `HOTEL_HOLD_MINUTES=1`:
  - the main one on `E2E_PORT` (default 3100), with `MAIL_TRANSPORT=file` and `MAIL_DIR` set to `e2eMailDir` (exported; `E2E_MAIL_DIR`, default `arahastay-e2e-mail` in the OS temp directory);
  - an admin one on `E2E_ADMIN_PORT` (default 3101) that also has `ADMIN_LOCAL_ACCESS=1` on 127.0.0.1;
  - one on `E2E_VERCEL_PORT` (default 3102) with `VERCEL=1` as well, where admin, the force switch and short holds must all stay off.

  With `E2E_BASE_URL` set, no server starts; set `E2E_ADMIN_BASE_URL` and `E2E_VERCEL_BASE_URL` to the other two.
- `e2e/support/` is shared by every spec: `test.ts` (Playwright's `test` with blank map tiles in every context, so no test reaches the real tile server), `plan.ts` (the seed plan, `LOCALES`, and each area's open nights: `openStay(area, n, testInfo)`, a different night per project), `messages.ts` (`text(locale, area, path, values)`, formatted by next-intl as the pages do), and every test fails at once with a "re-seed" message when today in Tokyo is no longer the day the database was seeded for, `errors.ts` (console errors, page errors and CSP violations), `api.ts` (holds and bookings through the JSON API), `db.ts` (the server's bookings and holds, and a staff cancellation that gives a test's room back), `mail.ts`, `force.ts`, `tiles.ts` and `servers.ts`.
- A run books rooms on its nights; re-seed a fresh database before running the whole suite again.
- CI starts Postgres 17 on the runner's loopback with a password made for the run, migrates a template database for `TEST_DATABASE_URL` before `npm test`, and migrates, verifies and seeds the app database before Playwright.

| Required by the spec                       | Covered by                                                                                                                                                      |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–8: search to confirmation, email, stored | `e2e/journey`: home date picker, search, property, booking and payment in every language on both projects; the email and the stored booking are checked         |
| 29 February, stays across February         | TheHotel's date tests; the picker's month tests; E2E picks 2028-02-29, books 27 February to 1 March 2028 and refuses 2027-02-29 in the URL                      |
| Same-day booking                           | E2E books tonight (`e2e/booking/flow.spec.ts`) and checks a same-day guest in (`e2e/admin/bookings.spec.ts`)                                                    |
| Check-out before check-in                  | stay query tests; E2E with reversed dates in the URL; the picker never offers them                                                                              |
| Last room race                             | TheHotel's database tests; `e2e/stays/race.spec.ts` (eight holds at once, one wins; one hold paid from four tabs, one charge); two browsers on a one-room night |
| Cancellation window in JST                 | TheHotel's cancellation tests; `e2e/admin/cancellation.spec.ts` cancels stays one to three days out from a Los Angeles browser at the Japan-time fee            |
| Five languages, no broken CJK              | the smoke test on the home, search and property pages; the journey, booking flow and emails in every language                                                   |
| Hold expiry                                | `e2e/booking/expiry.spec.ts` with one-minute holds                                                                                                              |
| Mocked success, decline, timeout           | adapter tests; `e2e/booking/matrix.spec.ts`: card, Alipay, WeChat Pay and Kakao Pay each forced to success, decline and timeout                                 |
| Network errors                             | an aborted `POST /bookings` then Check again makes one booking; a lost hold request on the property page                                                        |
| Mobile bottom bar, three steps             | the phone project: the journey books from the property page's bar and pays from the booking page's bar                                                          |
| Admin closed                               | `e2e/admin/access.spec.ts` (no opt-in, foreign `Host`, cross-site) and `e2e/admin/vercel.spec.ts` (`VERCEL=1`)                                                  |
| Finding and cancelling a booking later     | Deferred until login exists; staff cancel from admin                                                                                                            |

## Seams between parts

- `src/lib/stay-query.ts`: `readStayQuery`, `writeStayQuery` and `occupancyOf`, between the URL's `checkIn`, `checkOut`, `guests`, `rooms` and `tier` and TheHotel's `Stay`, `Occupancy` and `minTier`.
- `src/lib/map-tiles.ts`: `mapTiles()` gives `LocationMap` the tile URL and attribution (from `MAP_TILE_URL` and `MAP_TILE_ATTRIBUTION`, OpenStreetMap by default); the CSP's `img-src` follows the same URL. Leaflet must load lazily, never on first paint.
- `src/server/hotel.ts`: `hotel`, the `HotelDeps` for Server Components and Server Actions. `src/server/jobs.ts`: `settleBooking(id)` for admin Server Actions. `src/server/hold-cookie.ts`: `HOLD_COOKIE` and `readHoldIds` for the booking pages. `src/server/load.ts`: `findHold`, `findBooking`, `findBookingOfHold`. `src/server/booking-answers.ts`: `pendingAnswer` and the booking API's redaction.
- `src/components/search/SearchForm.tsx`: `SearchForm` (props `action`, `defaults`, `today`, `horizonDays`, `maxNights`, `maxRooms`; optional `closedDates`, `regions`, `issues` (a `readStayQuery` or `readSearch` result's issues, shown on their fields), `withTier`, and `id` with `submit="outside"` for a submit button elsewhere, as the hero's CTA). `searchBounds(hotel.clock.now(), hotel.settings)` (`bounds.ts`) gives `today`, `horizonDays`, `maxNights` and `maxRooms`. `src/components/reviews/`: `RatingBadge` (`rating`, `size?`), `ReviewList` (`reviews`, `rating?`, `labelledBy?`). `src/components/location/LocationMap.tsx`: `LocationMap` (`name`, `location`, `places` = `nearby`, `tiles?`), a Server Component that always renders the plain list of places and travel times, as map tiles may be slow or unreachable for some guests, and loads Leaflet only when the map comes near the screen. The home page, `/search` and the property page use them; `withTier={false}` leaves the tier field out on the property page.
- `src/components/booking/StepIndicator.tsx`: `StepIndicator` (`current`: 1 on `/search`, 2 on the property page, 3 on `/book/[holdId]`).
- `src/components/layout/BookDirectLink.tsx`: the header's and the phone bar's "Book direct".
- `src/i18n/ClientMessages.tsx`: `ClientMessages` (`areas`), the message areas a page's client components need, plus `common`. The layout sends `common` only; the `search`, `stays`, `book/[holdId]` and `book/return` segment layouts and the home page's search form add theirs, so no page ships the admin or home copy to the browser. A client component that reads a new area needs it added there.
- `src/payments`: `paymentsFor`. `src/email`: `renderBookingEmail`, `mailTransport`. `src/lib/admin-access`: `adminGuard`, the one place real authentication plugs in.
