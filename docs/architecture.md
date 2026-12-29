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

- `@gahyki/thehotel` is an npm git dependency pinned to a 64-hex TheHotel commit, with the Prisma 8 packages and `pg` listed beside it (TheHotel's `docs/consuming.md`). Upgrading means moving the pin.
- Prisma 8 has no generated client and no generate step. `prisma.config.ts` is `definePrismaConfig({ orm: thehotelOrmConfig({ connection: process.env.DATABASE_URL }) })`. `prisma db push` is gone in Prisma 8, so the first run is `npm install && npx prisma db update --no-advance-ref && npm run seed && npm run dev`.
- `src/server/hotel.ts` builds one `HotelDeps` per process: `createHotelDb({ url: process.env.DATABASE_URL, poolMax: 3 })` (a missing URL is fine during `next build`), the system clock and the settings. Only server code imports `src/server/`.
- Settings (`src/server/settings.ts`): `clientIpHeader` is `x-real-ip` on Vercel (Vercel overwrites the forwarded-for headers, so a client cannot set it) and `null` locally. `HOTEL_HOLD_MINUTES` (integer 1 to 60) shortens holds for the E2E server only. Everything else is TheHotel's default; keep `bookingHorizonDays` at 540 or more, since the demo's stays across 29 February 2028 depend on it.
- Reads happen in Server Components that call TheHotel directly (`searchProperties`, `getPropertyDetail`, `listReviews`, `getHold`, `getBooking`), so pages arrive rendered with no extra HTTP hop. Writes go from client components to the JSON API, so TheHotel's request rules (JSON bodies only, the client key, public views) cover every one.
- Client components use `import type` for TheHotel; the only runtime entry they import is `/dates` (pure date math). `/testing` is for `src/seed/` and `e2e/` only; a test fails if app code imports it.

## API routes

`src/app/api/hotel/[...path]/route.ts` mounts TheHotel's handler behind one wrapper:

```ts
const api = createBookingApi({ deps: hotel, payments: paymentsFor, adminGuard, basePath: "/api/hotel" });

async function handle(request: Request): Promise<Response> {
  const response = await api.handle(request);
  const change = await readChange(request, response); // the hold or booking a successful write touched
  if (change?.holdId) await rememberHold(change.holdId);
  if (change?.bookingId) after(() => settleBooking(change.bookingId));
  return response;
}

export const dynamic = "force-dynamic";
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
```

- `readChange` takes the hold id from `POST /holds` and the booking id from `POST /bookings`, `POST /bookings/:id/payment` and the admin booking actions (from the path or the response body).
- `rememberHold` adds the hold id to `arahastay_holds`, an HttpOnly, SameSite=Lax cookie (Secure on HTTPS, 24 hours, the last 5 ids). Only that browser can open the confirmation page of a booking made from those holds.
- `settleBooking(id)` (`src/server/jobs.ts`) runs `deliverPendingMessages` and `resolvePendingPayments` for that booking after the response is sent. `after()` is best effort, so `POST /api/jobs` runs `sweepExpiredHolds`, `resolvePendingPayments` and `deliverPendingMessages` for everything on a schedule. It accepts only `Authorization: Bearer <CRON_SECRET>` (constant-time compare) and refuses every request while `CRON_SECRET` is unset.
- `src/proxy.ts` skips `/api`, so API calls get no locale redirect; clients add `?locale=<page locale>`.

## The booking flow

Three steps. URLs carry the stay as `checkIn`, `checkOut`, `adults`, `children`, `rooms` (and `minTier` in search). `src/lib/stay-query.ts` reads and writes them with TheHotel's `/dates`, so a bad date (2027-02-29, check-out not after check-in, a past date, beyond the horizon) shows a translated error on the field instead of results.

1. **Dates** (the home page's `#search`, `/search`). The date picker builds its months with `IsoDate` math, never the browser's time zone: today in Asia/Tokyo, the horizon and the 30-night limit come from the server as props. Check-in today is allowed; 29 February exists only in leap years. `/search` calls `searchProperties` and lists properties with the lowest tax-inclusive total for the whole stay.
2. **Room** (`/stays/[slug]`). `getPropertyDetail({ slug }, { stay, occupancy })` gives the tiers (Double King first), room types, amenities, photos and live `offers`; each rate plan shows its tax-inclusive total and its cancellation terms, and room types missing from `offers` show as sold out for those dates. "Only N left" appears only when an offer is `scarce`. Choosing a rate plan sends `POST /api/hotel/holds { ratePlanId, checkIn, checkOut, adults, children, rooms }`; the hold keeps the rooms out of sale for 15 minutes and carries the quote and the policy snapshot. The browser goes on to `/book/[holdId]`.
3. **Guest details and payment** (`/book/[holdId]`). The server reads `getHold`; an expired or used hold shows the expired panel. One page holds the guest form, the review, the payment method (card, Alipay, WeChat Pay, Kakao Pay) and Pay with the total; on phones the bottom bar keeps the total and Pay in reach.
   - Guest form: given and family name in any script, in the locale's usual order; a Latin-script name too when the name is not Latin (`detectNameScript`); email; phone as a country (+81, +82, +86, +886 first, then all others) and number, sent as `phone` and `phoneCountry`. `VALIDATION_FAILED` issues map back to fields by path.
   - Review: the lines of `hold.quote` (room nights, fees, 10% consumption tax) and the total, the policy text `renderPolicyText(hold.policy, locale)`, the free-cancellation deadline and check-in and check-out times, all in JST. `guest.locale` is the page's locale, so the policy text TheHotel stores is the text the guest read.
   - Pay sends `POST /api/hotel/bookings { holdId, guest, payment: { method, token }, acceptTerms: true }`; later tries send `POST /api/hotel/bookings/:id/payment`.

| Result                                  | What the page shows                                                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `confirmed`                             | `/book/confirmation/[bookingId]`: reference, stay, room, total with tax, the stored policy text, check-in and check-out in JST, "we have emailed you"                    |
| `action_required`                       | redirect: the browser opens `action.url` (same-site paths only for the mocks; an allowlist of provider origins later). QR: the code, "Open payment page", re-check every 3 s |
| `declined`                              | the reason in the guest's language, attempts left, the hold countdown; any method may be tried again                                                                    |
| `pending` (timeout or provider error)   | "We are confirming your payment; you will not be charged twice", one automatic re-check, then Check again, which resends the same attempt                               |
| `failed`                                | the reason (attempts used up, hold expired, room lost, provider error); the rooms are released; Search again keeps the stay                                             |
| network error (no answer)               | Check again repeats `POST /bookings` with the same hold; TheHotel treats it as a retry, never a second booking                                                         |
| `PAYMENT_IN_PROGRESS`                   | "Still processing", then a re-check                                                                                                                                      |
| `HOLD_EXPIRED`, `HOLD_NOT_FOUND`        | the expired panel; Search again (same dates)                                                                                                                             |
| `PRICE_CHANGED`                         | the new total, and back to step 2                                                                                                                                        |
| `INVENTORY_UNAVAILABLE` (creating hold) | "Someone just booked the last one", and the offers reload                                                                                                                |
| `HOLD_LIMIT_REACHED`                    | "You already have rooms on hold", with the time until the oldest one ends                                                                                               |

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
  ledger.ts       the mock provider's records by idempotency key
  force.ts        the development force switch
  mock-provider/  the stand-in provider page and its strings in all five languages
```

- Each adapter implements TheHotel's `PaymentPort` (`authorize`, `capture`, `cancelAuthorization`, `refund`, `retrieve`). Every place a real provider would be called has `// TODO: integrate real <provider> call` and returns a realistic mocked result: provider-style references and responses (`pi_mock_…`; `out_trade_no` and `trade_no`; `transaction_id` and `code_url`; `tid` and `pg_token`), integer JPY, 300 to 800 ms of delay. A test checks that every call site has its TODO.
- Card is shaped like a payment intent with manual capture: authorize answers `authorized`, capture `captured`. Its form is a mock element that never asks for or sends a card number, only a mock token; the real provider's element goes where its TODO says.
- Alipay and Kakao Pay answer `action_required` with a redirect, WeChat Pay with a QR code. All point at the mock provider page `/mock-pay/[method]` (same-site paths built from `metadata.bookingId` and the call's locale), which offers Approve and Cancel and returns to `/book/return/[bookingId]` with the decision in the query. `retrieve` then answers `captured`, or `declined` with `wallet_cancelled`.
- The ledger makes a repeated key return the original result. It lives in process memory: complete on one server (local, E2E), while on Vercel each instance has its own, so a lookup can miss and answer "never seen"; TheHotel then resends with the same key. Real providers keep their own records.
- Force switch: `?mockPayment=<outcome>` on the booking page (the page sends it on as the `x-mock-payment` header) or that header on an API call sets the next authorize's outcome: `success`, `decline` or `decline:<code>`, `timeout`, `charged_then_timeout` (recorded, but the reply timed out; one server only), `error` (retryable), `fatal`, `action` (card asks for 3-D Secure). It works only when `MOCK_PAYMENT_CONTROLS=1`; otherwise it is ignored. It is never tied to `NODE_ENV`, and deployments never set it.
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

`npm run seed` fills an empty database (it refuses otherwise) with TheHotel's fixture builders (`buildPropertyFixture`, `insertPropertyFixture`, `insertBookingFixture`, then `findInventoryDrift` must be empty), relative to today in Asia/Tokyo or `SEED_TODAY=YYYY-MM-DD`. Copy is original and in all five languages; photos are the site's placeholders.

| Property            | Region / area         | Tiers, best first                                     | Cancellation                                     |
| ------------------- | --------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| Near Araha Beach    | okinawa / chatan      | Double King, Family Suite, Deluxe Twin, Standard Twin | free until 48 h, 50% until 24 h, then 100%       |
| By American Village | okinawa / chatan      | Double King, Junior Suite, Superior Double            | free until 7 days, 30% until 72 h, 50% until 24 h, then 100% |
| Miyakojima          | miyako / miyakojima   | Double King, Deluxe Double, Standard Twin             | free until 72 h, then 100%                       |

- Every room type has a flexible and a non-refundable plan, and rooms from today (same-day booking) to 31 March 2028.
- Fully booked nights, made of booking fixtures so admin lists them: the Araha Beach Double King on 29 February 2028 (its other tiers and the other properties stay open, so 27 February to 1 March 2028 is bookable), and the American Village property tonight.
- Dates of their own for the E2E tests (one-room nights for the last-room race, open nights for each payment path), so parallel tests never share rooms. `src/seed/plan.ts` gives every such date as a pure function of today, for the seed and the tests.
- SAMPLE reviews in all five languages, from guests from Taiwan, China, Korea, Japan and elsewhere. While a sample review counts (`includesSamples`), ratings say "sample reviews", never "verified". Replace them with real, verified reviews before launch.
- Fixture guests use `example.com` addresses.

## Deployment: Vercel Hobby and Neon Free

- Vercel runs `next build` with Node 24.x. The build needs no database, and every page renders per request (the CSP nonce).
- Neon: production uses the project's main branch, preview deployments a second branch. `DATABASE_URL` is Neon's pooled connection string. Free computes suspend after 5 minutes idle and that cannot be turned off, so the first request after a quiet spell is slower; storage is 1 GB per branch.
- Migrations never run in the Vercel build, because a preview build would change production. Before deploying a TheHotel pin that adds migrations, run `npx prisma db migrate --no-advance-ref`, then `npx prisma db verify`, against that branch from a trusted machine. Run `npm run seed` once per new database.
- Jobs: a Vercel Schedule (beta) with a path target sends `POST /api/jobs` every 15 minutes, the shortest Hobby allows. Legacy Cron Jobs on Hobby run once a day at most, at any time within the hour, so they serve only as a fallback.
- Put the Vercel function region next to the Neon region.
- Environment: `DATABASE_URL`, `CRON_SECRET` (16 or more random characters), `MAIL_TRANSPORT=log`, `MAIL_FROM`. Never set `MOCK_PAYMENT_CONTROLS` or `ADMIN_LOCAL_ACCESS` there.

## Tests

- Vitest covers pure modules and view models; `*.db.test.ts` need `TEST_DATABASE_URL`, fail when `CI=true` and skip with a message locally.
- Playwright runs on desktop and phone against `npm run start` with a freshly migrated and seeded database, `MOCK_PAYMENT_CONTROLS=1`, `HOTEL_HOLD_MINUTES=1` and `MAIL_DIR`; admin specs add `HOST=127.0.0.1 ADMIN_LOCAL_ACCESS=1`. `e2e/support/` holds the shared helpers (the seed plan, the mail reader, the force switch).

| Required by the spec                     | Covered by                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 29 February, stays across February       | TheHotel's date tests; the date picker's month tests; E2E books 27 February to 1 March 2028 and rejects 2027-02-29 |
| Same-day booking                         | E2E books tonight                                                                                |
| Check-out before check-in                | stay query tests; E2E with reversed dates in the URL                                             |
| Last room race                           | TheHotel's database tests; E2E with two browsers on a one-room night                             |
| Cancellation window in JST               | TheHotel's cancellation tests; E2E reads the JST deadline on the review and the admin preview    |
| Five languages, no broken CJK            | the smoke test; the booking flow and the confirmation email in every locale                     |
| Hold expiry                              | E2E with one-minute holds                                                                        |
| Mocked success, decline, timeout         | adapter tests; E2E through the force switch                                                      |
| Mobile bottom bar, three steps           | E2E on the phone project                                                                         |

## Seams between parts

- `src/lib/stay-query.ts`: stay URL parameters to and from `Stay`, `Occupancy` and `minTier`.
- `src/components/search/`: `SearchForm` (props `action`, `defaults`, `today`, `horizonDays`, `maxNights`, `closedDates?`); `src/components/reviews/`: `RatingBadge`, `ReviewList`; `src/components/location/`: `LocationMap` (always with a plain list of places and travel times, as map tiles may be slow or unreachable for some guests). The property page leaves slots for them.
- `src/components/booking/`: `StepIndicator`.
- `src/payments`: `paymentsFor`. `src/email`: `renderBookingEmail`, `mailTransport`. `src/lib/admin-access`: `adminGuard`. Until their owners fill them in, each answers fail-closed (every payment call a non-retryable error, every send an error, every admin request refused).
