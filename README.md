# Araha Stay

The direct-booking site for Araha Stay: spacious apartment stays in Okinawa for guests from Japan, China, Taiwan, Korea and beyond. Guests pick dates and guests on the home page, choose one of the building's suites on its page, and book in three steps with a mocked card, Alipay, WeChat Pay or Kakao Pay payment, in Japanese, English, Simplified Chinese, Traditional Chinese or Korean. Prices are in yen with tax included.

The site has one building today, and its pages are that building's: "Check availability" goes straight to its rooms, with no results list and no region filter. Everything for more buildings (search results, the region filter, a rating across buildings) is still there and switches on by itself when TheHotel lists a second one ([One building today, more later](#one-building-today-more-later)).

Japanese is the default: `/` opens in Japanese unless the browser asks for a language the site has. A browser set to Chinese, Korean or English starts in its own language (Hong Kong and Traditional Chinese browsers in Traditional Chinese), and the language of the last page opened, picked with the switcher or reached by a link, is kept for the next visit and beats the browser's.

Next.js 16 (App Router), TypeScript, Tailwind CSS 4, next-intl 4, Postgres through Prisma 8. Bookings, rooms, prices, cancellation rules and guest profiles come from the [TheHotel](https://github.com/Gahyki/TheHotel) library, pinned to a commit in `package.json`.

There is no login: guests book without an account. Finding or cancelling a booking later (the spec's scenario 10) is deferred until an auth library exists; until then staff cancel from the admin pages, which open only on a local machine.

Payments and email are mocks: a deployment takes no money and sends no email, and its admin is closed. A real launch needs a payment provider, a mail provider and staff sign-in, not just real content ([Before a real launch](docs/deploy.md#before-a-real-launch)).

## Run it

Node 24 and an empty Postgres database (17 works).

```sh
cp .env.example .env    # then set DATABASE_URL
npm install && npm run db:push && npm run seed && npm run dev   # http://127.0.0.1:3000
```

Prisma 8 has no `prisma db push` (it fails with `CLI.V7_COMMAND`), so `npm run db:push` names its replacement, `prisma db update --no-advance-ref`. A throwaway database:

```sh
docker run --rm -d --name arahastay-pg -e POSTGRES_PASSWORD=<password> -p 127.0.0.1:5432:5432 postgres:17-alpine
# DATABASE_URL=postgres://postgres:<password>@127.0.0.1:5432/postgres
```

Servers listen on 127.0.0.1 only; `PORT=4000 npm run dev` picks another port. `npm run build && npm run start` runs the production build. `ADMIN_LOCAL_ACCESS=1 npm run dev` also opens the staff pages at `/ja/admin` (through `ssh -L`, forward the same port number: `ssh -L 3000:127.0.0.1:3000`).

## Environment

`.env.example` lists every variable with a placeholder. `.env` is read by Next.js, the Prisma CLI and the seed; the shell wins over it.

| Variable                                  | What it does                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                            | Postgres for the app, the CLI and the seed (on Vercel: Neon's pooled string)                      |
| `HOTEL_CLIENT_KEY_SECRET`                 | Keys the hold cap, the hold cookie and the mock payment links; Vercel needs 32+ random characters |
| `CRON_SECRET`                             | Bearer token for `POST /api/jobs` (16 or more characters); unset, the route refuses everything    |
| `MAIL_TRANSPORT`, `MAIL_DIR`, `MAIL_FROM` | `file` (local default: one `.txt`, `.html` and `.json` per email in `MAIL_DIR`) or `log`          |
| `MAP_TILE_URL`, `MAP_TILE_ATTRIBUTION`    | Map tiles; OpenStreetMap by default, which allows light use only                                  |
| `MOCK_PAYMENT_CONTROLS=1`                 | Local only: `?mockPayment=success\|decline\|timeout\|…` on the booking page forces the outcome    |
| `ADMIN_LOCAL_ACCESS=1`                    | Local only: opens `/admin` on a 127.0.0.1 server                                                  |
| `HOTEL_HOLD_MINUTES`                      | Local only: shorter holds (the E2E server uses 1)                                                 |
| `SEED_TODAY`                              | The seed's "today" (YYYY-MM-DD), default today in Asia/Tokyo                                      |

The four local-only switches do nothing on a Vercel deployment.

## Demo data

`npm run seed` fills an empty database (it refuses otherwise): the one real building, Araha Stay in Chatan, with its own units (Royal Family Suite, Large Family Suite ×2, Family Suite), beds, guests, seasonal prices and 14-day cancellation policy (facts from its own site; prices assumed to include tax, [docs/architecture.md](docs/architecture.md#demo-data-srcseed)), inventory from today through the booking horizon (which takes in the next 29 February, 2028-02-29), a fully booked night, a one-unit-left night, fixture bookings with `example.com` guests, and 15 reviews. The made-up second building of the multi-building tests lives in `e2e/multi/`, never in the seed. The reviews are SAMPLE content (`source: 'sample'`) and the site says so; replace them with real, verified guest reviews before going live, and never hard-code reviews or ratings. The photos in `public/photos/` are openly licensed placeholders ([ATTRIBUTION.md](public/photos/ATTRIBUTION.md)); the property's own replace them where a clone has them ([Photos](#photos)). A seed that stopped partway leaves a database it then refuses: drop and create the database again (or see `docs/deploy.md` step 4), migrate and seed. Do the same with a database migrated under a TheHotel pin from before its one migration, `20261231T1624_init` (a local preview, say): `npm run db:migrate` stops on it (`MIGRATION.SIGNATURE_NOT_IN_GRAPH`) ([docs/deploy.md](docs/deploy.md#4-migrate-and-seed-from-the-terminal) step 4).

## Checks

| Command                  | What it runs                                                                                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`      | `next typegen`, then `tsc`                                                                                                                                 |
| `npm run lint`           | Biome (lint and format; `npm run format` fixes)                                                                                                            |
| `npm test`               | Vitest; database tests (`*.db.test.ts`) clone the migrated template database in `TEST_DATABASE_URL`, skip locally when it is unset and fail in CI          |
| `npm run test:db`        | Only the database tests; fails without `TEST_DATABASE_URL` (migrate the template first: `DATABASE_URL=<template> npm run db:migrate`)                      |
| `npm run test:e2e`       | Playwright on desktop and phone Chromium against `npm run start`: run `npm run build` first, on a freshly migrated and seeded `DATABASE_URL`               |
| `npm run seed:e2e-multi` | Seeds `E2E_MULTI_DATABASE_URL` (migrated, empty) for the multi-building E2E project: the demo seed and a made-up second building                           |
| `npm run check:leaks`    | Fails on anything in tracked files or history that names a real machine, a secret or a network or email address, or holds one of the property's own photos |
| `npm run test:leaks`     | The leak guard's own tests                                                                                                                                 |

Playwright starts five production servers (ports 3100 to 3104, or `E2E_PORT`, `E2E_ADMIN_PORT`, `E2E_VERCEL_PORT`, `E2E_MULTI_PORT`, `E2E_NO_DB_PORT`): the main one with the force switch and one-minute holds, one with the admin opt-in, one that runs as on Vercel, one on `E2E_MULTI_DATABASE_URL`, a database of its own with a second building, for the `multi` project (`e2e/multi`), and one whose database is out of reach, for the site's error page (`e2e/errors`). Create the multi-building database, migrate it (`DATABASE_URL=<its url> npm run db:migrate`) and run `npm run seed:e2e-multi`; without `E2E_MULTI_DATABASE_URL` the `multi` project is left out with a note, and CI fails. A run books rooms, so re-seed a fresh database before the next full run. The seed's dates are relative to its day in Tokyo: once that day has passed (midnight JST, 15:00 UTC), every test fails with a re-seed message. `npx playwright install chromium` gets the browser; the smoke test fails on characters drawn as empty boxes, so Linux needs Noto CJK fonts (CI gets them from `playwright install --with-deps`). Every binary file is pinned in `scripts/binary-files.sha256`; patterns only this machine should know go in `.git/leak-patterns`, never in the work tree.

## One building today, more later

The site decides its shape from the buildings TheHotel lists, on the server, for each request (`src/lib/site-mode.ts`; no flag, nothing to configure):

| TheHotel lists | Home page                                                                                                     | `/search`                                                                                   | Search again              |
| -------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------- |
| one building   | "Check availability" opens its rooms; its rooms as cards; its own rating ("from guests who stayed at …")      | a 307 to its rooms, with the stay; no results list and no region filter                     | its rooms, with the stay  |
| two or more    | "Check availability" opens the search; a card per building; one rating across them; a place list per building | results per building, rooms and prices only, the region filter, unavailable buildings apart | the search, with the stay |

The room class field (the spec's minimum tier) is on the building's page and offers its own tiers by name; with more buildings `/search` offers the first building's, and TheHotel matches the others by class. Adding a building later:

1. Add it to the seed, beside the first (`src/seed/properties.ts`, its content, rates and inventory in `src/seed/`): property, region and area, its own tier ladder, room types, rate plans, cancellation policy, inventory, content. The seed, its tests and the photo plan then know it. There is no staff screen yet, and the seed refuses a database that has a building, so a live database gets the new one from a one-off script with the same fixture builders, in `src/seed/write.ts`'s order (`e2e/multi/building.ts` adds a made-up second building to the seed's data for the tests).
2. Give it photos: placeholders in TheHotel, and its own in `scripts/photos/plan.ts` under its slug ([Photos](#photos)), which must be a seeded slug.
3. Nothing else: with two listed, the search, the region filter and the cross-building rating appear, and the home page lists both. The `multi` E2E project shows those paths working.

Every building must be in Japan's time zone: `SITE_TIME_ZONE` (Asia/Tokyo) decides today, the date picker and the URL's stay for all of them, and the stored cancellation policy and the past-date error say "Japan time". A building elsewhere needs the zone per building first.

Where the site differs from the original spec, by the owner's decisions:

- **One building**, not several properties: the multi-building paths are kept but stay off until a second building exists.
- **Each building names its own tiers.** The top one is the real top unit, the Royal Family Suite, not a "Double King" (no bed in the building is king-size). TheHotel ranks every building's ladder and compares buildings by class.
- **The building's own cancellation policy**: 100% from the 14th day before check-in (by the calendar in Japan, so free until 00:00 JST that day), no-shows included, free before it, instead of the spec's 48-hour example. Its two-night minimum and free stays for young children are not adopted.

## Photos

The property's own photos and its logo stay out of git, since the repo is public. They live in `public/photos/site/`, which `.gitignore` ignores and `npm run check:leaks` fails on if a file from it is tracked, about to be added or in any commit. A clone without the folder (a fresh clone, CI's main job) shows the openly licensed placeholders and the site's own mark, exactly as before.

```sh
npm run photos:import -- <folder with the original photos>   # rewrites public/photos/site/ and nothing else
npm run build                                                 # or restart npm run dev: the build reads the folder
```

- `scripts/photos/plan.ts` names the original for each slot, with its alt text in all five languages; edit it to use other photos. Its property slugs and room type codes must be the seed's (`scripts/photos/build.test.ts`), or the slots would quietly keep their placeholders. The import resizes (at most 2048 px wide, never enlarged), re-encodes as JPEG without metadata, names each file by its content (a changed photo gets a new URL) and writes `manifest.json` with sizes, blur placeholders, alt text and captions.
- Slots: the home hero, and for the seed's building (`araha-stay`) its gallery (the whole building; the first photo is its cover on the home page and in search once there are more buildings), each room card by room type code (also the home page's room cards) (a photo of that listing's own unit) and the neighborhood photos above the home page's map (without the hero's). A slot the manifest leaves out keeps its placeholder. The credits page then says the property's own photos are its own or used with permission, and lists the placeholders. TheHotel's JSON API still returns the stored placeholders.
- The logo: `plan.ts`'s `logo` names the owner's file (`logo.png`, araha-stay.jp's own, 1885 × 587 with transparency), its alt text in all five languages (the wordmark's is the name it shows, "Araha Stay", in each) and `wordmark.top`, the row of the original the header's wordmark starts at (below the small Japanese line, which would be a blur at the header's height). Put the file in the same folder as the photos and import: the import writes two PNGs, the whole logo (footer) and the wordmark (header), at most 1200 px wide, without metadata, and their entry in `manifest.json`. A new logo with another layout needs its own `top`; a file without that line takes `top: 0`. Without a logo in the manifest, the header and footer show the site's own mark.
- `next.config.ts` points the `site-photos-manifest` import at the manifest when the folder is there (else `src/lib/site-photos/none.json`), so the pages get it at build time and `next/image` serves the files from `public/`. Unit tests always see none.
- CI's `own-photos` job imports a flat-colored stand-in for every photo the plan names, and a navy one for the logo (`node scripts/photos/fixture.ts <folder>`), builds, checks that no file in `.next/static` names `/photos/site/`, and runs `e2e/photos` and `e2e/multi` on that build, so the slots, the hero (with no words over it), the logo and the covers in search results are tested without the real ones.
- Local preview: import (or copy the folder in) in the clone the preview builds from, then build.
- Vercel: `vercel deploy` from that clone uploads the folder, since the CLI skips only its own defaults and `.vercelignore`'s entries, never `.gitignore`'s ([docs/deploy.md](docs/deploy.md#the-propertys-own-photos)). Keep the folder out of `.vercelignore`. A deployment built from Git has only the placeholders.

## How it converts

The owner chose the "Quiet" design: a minimal main view with every function kept, a tropical holiday that feels luxurious ([docs/ui.md](docs/ui.md)).

- **Above the fold**: the owner's logo, one photo of the sea, then on the warm white under it the promise, a single booking bar (dates, guests, rooms and "Check availability", which opens the building's rooms) and the three steps. On short phones the photo gives way, so "Check availability" sits above the bottom bar, with dates chosen or not, down to 320 × 568.
- **Then, in order**: the rooms, the rating and three guest quotes from stored reviews (one at a time, labelled "sample" while they are) with every review behind "Read all reviews", then the neighborhood. No "Why book direct" section.
- **Choosing a room**: the building's page (where every search goes with one building) has only what choosing needs: its photos, what the stay has, the facts, the tier ladder, the steps, Search again, the room cards and the phone bar. No reviews and no neighborhood there; they are on the home page. The same holds with more buildings, for every building's page and for `/search`, whose results show each building's photo, name, rooms and prices, with no place, tagline or rating.
- **Real prices first**: every price is the tax-inclusive yen total for the whole stay, shown on room cards (and search results with more buildings), the review and the confirmation. "Only 1 left" appears only where TheHotel's inventory says so.
- **Rooms**: the building's own tier ladder, its top suite first, large photos of each unit, amenities with icons and names, each rate plan's free-cancellation deadline in Japan time.
- **Three steps**: dates (home), room (the building's page), details and payment, with a step indicator on each. On phones a bottom bar keeps the dates, the total and Book (then Pay) under the thumb, next to the language switcher.
- **Trust**: the owner's own logo, names in any script with their Latin form, phone numbers for +81, +82, +86, +886 and the rest, and the cancellation policy in the guest's language at review, confirmation and in the email.
- **Location**: a plain list of nearby places with minutes on foot or by car, which always renders, and a map in its own colors that loads only when it comes into view.
- **Quiet by design**: a warm white page, one deep lagoon accent, wide spaces, one photo at a time; Latin headings in Cormorant Garamond, Japanese, Chinese and Korean ones in each language's own system serif. The other quotes and photos, every review, and on wide screens each room's photo open when the guest asks for them.
- **Speed**: one 23 KB Latin display font and no other web fonts, no third-party scripts, AVIF/WebP images sized per device, the hero image fetched first and the logo after it. Lighthouse (mobile) scores about 1.00 on the home and property pages.

## Docs

- [docs/architecture.md](docs/architecture.md): how the site uses TheHotel, the booking flow, payments, email, admin, demo data and tests (leap years, cancellation windows in the building's zone and inventory locking live in TheHotel; the site supplies the Japan settings: zone, yen, tax, address, languages and payment methods; this page says where)
- [docs/deploy.md](docs/deploy.md): Vercel Hobby and Neon Free, step by step
- [docs/ui.md](docs/ui.md): the visual system and conversion patterns
