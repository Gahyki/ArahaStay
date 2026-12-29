# Araha Stay

The direct-booking site for Araha Stay: spacious apartment stays in Chatan, Okinawa, for guests from Japan, China, Taiwan, Korea and beyond. Next.js 16 (App Router), TypeScript, Tailwind CSS 4 and next-intl 4 in English, Simplified Chinese, Traditional Chinese, Japanese and Korean. Booking logic will come from the TheHotel library; it is not wired in yet.

## Run

Node 24.

```sh
npm install
npm run dev                     # http://127.0.0.1:3000
npm run build && npm run start  # production build
```

Servers listen on 127.0.0.1 only. `HOST` and `PORT` in the shell override that (`PORT=4000 npm run dev`).

## Checks

| Command               | What it runs                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`        | Biome (lint and format check; `npm run format` fixes)                                                                                                                   |
| `npm run typecheck`   | `next typegen`, then `tsc`                                                                                                                                              |
| `npm test`            | Vitest unit tests (`src/**/*.test.ts`)                                                                                                                                  |
| `npm run test:e2e`    | Playwright on desktop and phone Chromium against `npm run start` on `E2E_PORT` (default 3100); run `npm run build` first, or set `E2E_BASE_URL` to a server you started |
| `npm run check:leaks` | The leak guard (below)                                                                                                                                                  |
| `npm run test:leaks`  | The leak guard's own tests                                                                                                                                              |

`@playwright/test` is pinned to 1.66.0 (Chromium build 1259); `npx playwright install chromium` if it isn't cached. The smoke test fails on characters drawn as empty boxes, so it needs CJK system fonts: macOS and Windows have them, on Linux install Noto CJK. CI gets fonts from `playwright install --with-deps`.

## Layout

| Path                                             | What it holds                                                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `src/app/[locale]/`                              | Pages; `layout.tsx` sets `<html lang>`, header, footer and the mobile bottom bar       |
| `src/components/ui/`                             | Primitives: Button, Card, Badge, Price, AmenityIcon, MobileBottomBar, Container        |
| `src/components/layout/`, `src/components/hero/` | Header, footer, language switcher, logo; the hero layout                               |
| `src/i18n/`                                      | Locales and routing, message loading, typed navigation                                 |
| `messages/<locale>/<area>.json`                  | Translations, one file per area so work on different areas never touches the same file |
| `src/lib/photos.ts`, `public/photos/`            | Photo manifest (size, blur placeholder, credit) and the optimized photos               |
| `src/proxy.ts`, `src/lib/security/csp.ts`        | Locale detection and the Content Security Policy                                       |
| `docs/ui.md`                                     | The visual system and conversion patterns                                              |

## Languages

URLs always carry the locale (`/en`, `/zh-CN`, `/zh-TW`, `/ja`, `/ko`). On a first visit to `/`, the browser's Accept-Language picks the locale (zh-HK and zh-Hant go to zh-TW, other Chinese to zh-CN, anything unsupported to English). Choosing a language in the switcher saves it in the `NEXT_LOCALE` cookie for a year, and that choice wins on later visits. The switcher sits in the header on desktop and in the bottom bar on phones.

Messages are split by area (`common`, `photos`, `home`, `search`, `booking`, `admin`), listed in `src/i18n/messages.ts`. English is the source of keys: `src/types/next-intl.d.ts` types every `t()` call from it, and a unit test fails when another locale lacks a key, has an empty value, or uses different placeholders. Dates and times use Asia/Tokyo.

## Security headers

`src/proxy.ts` gives every page request a fresh nonce and a Content Security Policy that allows only same-origin scripts carrying that nonce (`'strict-dynamic'`), same-origin styles, images and fonts, and no framing. Next.js adds the nonce to its own scripts, so every page renders per request. A feature that needs another origin (a map's tiles, a payment provider) must add it in `src/lib/security/csp.ts`. Other headers (nosniff, referrer policy, frame denial, HSTS, permissions policy) are in `next.config.ts`.

## Leak guard

The repo is public. `scripts/check-no-leaks.sh` fails when tracked or about-to-be-added files, file names, any earlier version of a file, commit messages, authors or tags name something about a real machine: home or temp paths, private addresses, internal hosts or package registries, the running machine's user, host and domain names, secrets or real email addresses. Lockfiles may only resolve packages from registry.npmjs.org or GitHub. Patterns that only this machine should know go one regex per line in `.git/leak-patterns` (or the file `ARAHASTAY_LEAK_PATTERNS` names), never in the work tree. Every binary file must be pinned in `scripts/binary-files.sha256`; after adding or changing a photo:

```sh
(cd public/photos && sha256sum *.jpg | sed 's#  #  public/photos/#') > scripts/binary-files.sha256
```

## Before launch

- The photos in `public/photos/` are placeholders under open licenses ([ATTRIBUTION.md](public/photos/ATTRIBUTION.md)), credited on `/<locale>/credits`. Replace them with the property's own photos.
- Reviews and ratings must come from real, verified guest reviews. Never hard-code them.
