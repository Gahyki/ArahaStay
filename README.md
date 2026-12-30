# Araha Stay

The direct-booking site for Araha Stay: spacious apartment stays in Chatan, Okinawa, for guests from Japan, China, Taiwan, Korea and beyond. Next.js 16 (App Router), TypeScript, Tailwind CSS 4 and next-intl 4 in English, Simplified Chinese, Traditional Chinese, Japanese and Korean. Bookings, rooms, prices and guest data come from the [TheHotel](https://github.com/Gahyki/TheHotel) library, pinned to a commit in `package.json`; [docs/architecture.md](docs/architecture.md) says how the two meet.

## Run

Node 24 and a Postgres database (17 works; any empty database you own).

```sh
cp .env.example .env            # then set DATABASE_URL
npm install && npm run db:push && npm run seed && npm run dev   # http://127.0.0.1:3000
npm run build && npm run start  # production build
```

Servers listen on 127.0.0.1 only. `HOST` and `PORT` in the shell override that (`PORT=4000 npm run dev`). `.env` is read by Next.js, the Prisma CLI and the seed; a variable set in the shell wins. A throwaway local database:

```sh
docker run --rm -d --name arahastay-pg -e POSTGRES_PASSWORD=<password> -p 127.0.0.1:5432:5432 postgres:17-alpine
# DATABASE_URL=postgres://postgres:<password>@127.0.0.1:5432/postgres
```

## Database

The tables are TheHotel's: its Prisma 8 contract and migrations ship inside the installed package, and `prisma.config.ts` points the Prisma CLI at them. Nothing is generated. Prisma 8 has no `prisma db push` (it fails with `CLI.V7_COMMAND`), so `npm run db:push` is a name for its replacement.

| Command              | What it runs                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run db:push`    | `prisma db update --no-advance-ref`: makes a local or preview database match the contract, no history |
| `npm run db:migrate` | `prisma db migrate --no-advance-ref`: applies TheHotel's migrations (production, CI)                  |
| `npm run db:verify`  | `prisma db verify`: checks a database against the contract                                            |
| `npm run seed`       | Fills an empty database with the demo data (`src/seed/`, plain Node 24); refuses otherwise            |

The schema changes only when the TheHotel pin moves. `GET /api/hotel/health` answers `{"data":{"ok":true,"properties":<n>,...}}` once the app reaches the database.

## Checks

| Command               | What it runs                                                                                                                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`        | Biome (lint and format check; `npm run format` fixes)                                                                                                                                                            |
| `npm run typecheck`   | `next typegen`, then `tsc`                                                                                                                                                                                       |
| `npm test`            | Vitest unit tests (`src/**/*.test.ts`); database tests (`*.db.test.ts`) clone the migrated template database `TEST_DATABASE_URL` names, skip when it is unset and fail in CI                                     |
| `npm run test:e2e`    | Playwright on desktop and phone Chromium against `npm run start` on `E2E_PORT` (default 3100), with `DATABASE_URL` migrated and seeded; run `npm run build` first, or set `E2E_BASE_URL` to a server you started |
| `npm run check:leaks` | The leak guard (below)                                                                                                                                                                                           |
| `npm run test:leaks`  | The leak guard's own tests                                                                                                                                                                                       |

`@playwright/test` is pinned to 1.66.0 (Chromium build 1259); `npx playwright install chromium` if it isn't cached. The smoke test fails on characters drawn as empty boxes, so it needs CJK system fonts: macOS and Windows have them, on Linux install Noto CJK. CI gets fonts from `playwright install --with-deps`.

## Layout

| Path                                                   | What it holds                                                                          |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `src/app/[locale]/`                                    | Pages; `layout.tsx` sets `<html lang>`, header, footer and the mobile bottom bar       |
| `src/components/ui/`                                   | Primitives: Button, Card, Badge, Price, AmenityIcon, MobileBottomBar, Container        |
| `src/components/layout/`, `src/components/hero/`       | Header, footer, language switcher, logo; the hero layout                               |
| `src/i18n/`                                            | Locales and routing, message loading, typed navigation                                 |
| `messages/<locale>/<area>.json`                        | Translations, one file per area so work on different areas never touches the same file |
| `src/lib/photos.ts`, `public/photos/`                  | Photo manifest (size, blur placeholder, credit) and the optimized photos               |
| `src/proxy.ts`, `src/lib/security/csp.ts`              | Locale detection and the Content Security Policy                                       |
| `src/server/`, `src/app/api/`                          | TheHotel wired in: database, clock, settings, jobs; the booking API and `/api/jobs`    |
| `src/lib/stay-query.ts`                                | The stay in URLs: `?checkIn&checkOut&guests&rooms&tier`                                |
| `src/payments/`, `src/email/`, `src/lib/admin-access/` | Mock payments, booking emails, the admin guard                                         |
| `src/seed/`                                            | Demo data for `npm run seed`                                                           |
| `vercel.json`                                          | Function region and the 15-minute job schedule                                         |
| `docs/ui.md`                                           | The visual system and conversion patterns                                              |

## Languages

URLs always carry the locale (`/en`, `/zh-CN`, `/zh-TW`, `/ja`, `/ko`). On a first visit to `/`, the browser's Accept-Language picks the locale (zh-HK and zh-Hant go to zh-TW, other Chinese to zh-CN, anything unsupported to English). Choosing a language in the switcher saves it in the `NEXT_LOCALE` cookie for a year, and that choice wins on later visits. The switcher sits in the header on desktop and in the bottom bar on phones.

Messages are split by area (`common`, `photos`, `home`, `search`, `stays`, `booking`, `admin`, and `email`, which only the server reads), listed in `src/i18n/messages.ts`. English is the source of keys: `src/types/next-intl.d.ts` types every `t()` call from it, and a unit test fails when another locale lacks a key, has an empty value, or uses different placeholders. Dates and times use Asia/Tokyo.

## Security headers

`src/proxy.ts` gives every page request a fresh nonce and a Content Security Policy that allows only same-origin scripts carrying that nonce (`'strict-dynamic'`), same-origin styles, images and fonts, map tile images from the tile host, and no framing. Next.js adds the nonce to its own scripts, so every page renders per request. A feature that needs another origin (a payment provider) must add it in `src/lib/security/csp.ts`.

## Map tiles

The location map uses Leaflet with OpenStreetMap's tile server by default, which is free but best effort and for light use only: its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) requires the attribution on the map, an accurate `Referer` (the site's referrer policy sends its origin) and no bulk or offline downloading, and it may block heavy users without notice. For real traffic, set `MAP_TILE_URL` (an `https` template with `{z}`, `{x}`, `{y}` and a fixed host; the CSP follows it) and `MAP_TILE_ATTRIBUTION` to another provider. A plain list of nearby places always renders, with or without tiles. Other headers (nosniff, referrer policy, frame denial, HSTS, permissions policy) are in `next.config.ts`.

## Leak guard

The repo is public. `scripts/check-no-leaks.sh` fails when tracked or about-to-be-added files, file names, any earlier version of a file, commit messages, authors or tags name something about a real machine: home or temp paths, private addresses, internal hosts or package registries, the running machine's user, host and domain names, secrets or real email addresses. Lockfiles may only resolve packages from registry.npmjs.org or GitHub. Patterns that only this machine should know go one regex per line in `.git/leak-patterns` (or the file `ARAHASTAY_LEAK_PATTERNS` names), never in the work tree. Every binary file must be pinned in `scripts/binary-files.sha256`; after adding or changing a photo:

```sh
(cd public/photos && sha256sum *.jpg | sed 's#  #  public/photos/#') > scripts/binary-files.sha256
```

## Deploy

Vercel (Hobby) and Neon (Free); the details are in [docs/architecture.md](docs/architecture.md#deployment-vercel-hobby-and-neon-free). Set `DATABASE_URL` (Neon's pooled connection string), `HOTEL_CLIENT_KEY_SECRET` (32 or more random characters; without it the build and every request fail), `CRON_SECRET` (16 or more), `MAIL_TRANSPORT=log` and `MAIL_FROM`, and keep "Enable access to System Environment Variables" on: the app reads `VERCEL` to take the client IP from `x-real-ip`. Run `npm run db:migrate` against the database from a trusted machine before deploying a pin with new migrations; builds never migrate.

## Before launch

- The photos in `public/photos/` are placeholders under open licenses ([ATTRIBUTION.md](public/photos/ATTRIBUTION.md)), credited on `/<locale>/credits`. Replace them with the property's own photos.
- `npm run seed` writes SAMPLE reviews (`source: 'sample'`). Replace them with real, verified guest reviews before going live, and never hard-code reviews or ratings.
