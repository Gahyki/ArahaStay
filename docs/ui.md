# Visual system and conversion patterns

The site should feel like "your private Okinawa apartment": natural light, warm sand, soft turquoise sea, lots of space, real life in the photos. Everything below exists to get a guest from the first screen to a booked stay with as little doubt as possible.

## Color

Tokens live in `src/app/globals.css` (`@theme`). Tailwind's default palette is removed, so only these exist (`bg-sand-50`, `text-lagoon-800`, ...).

| Token                                   | Use                                                | Checked pair (WCAG AA)                              |
| --------------------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| `sand-50`                               | Page background                                    | `ink-900` text on it: 13.8                          |
| `sand-100`, `sand-200`                  | Sand bands, card borders, texture                  | `ink-600` on `sand-100`: 6.0                        |
| `sand-700`                              | Sand badge text                                    | on `sand-100`: 7.2                                  |
| `lagoon-50`, `lagoon-100`, `lagoon-300` | Turquoise surfaces and decoration; never text      |                                                     |
| `lagoon-700`                            | Primary button, links, icons                       | white on it: 5.8; on `sand-50`: 5.5                 |
| `lagoon-800`, `lagoon-900`              | Hover, secondary button text, focus ring           | `lagoon-800` on white: 7.8; ring on `sand-50`: 11.1 |
| `ink-900`, `ink-600`                    | Text, secondary text                               | `ink-600` on `sand-50`: 6.7                         |
| `ink-400`                               | Field and switcher borders                         | on white: 3.7 (3 needed for UI parts)               |
| `coral-50`, `coral-700`                 | Scarcity only ("Only 1 left"), from real inventory | 5.5                                                 |

`src/lib/contrast.test.ts` checks every pair the UI uses. Add a row there when you put a new color on a new background.

## Type

System fonts, chosen per locale by the `lang` attribute (`[lang="ja"]` and so on in `globals.css`):

- zh-CN: PingFang SC, Microsoft YaHei, Noto Sans CJK SC. zh-TW: PingFang TC, Microsoft JhengHei, Noto Sans CJK TC. ja: Hiragino Sans, Yu Gothic, Meiryo, Noto Sans CJK JP. ko: Apple SD Gothic Neo, Malgun Gothic, Noto Sans CJK KR. Latin text uses the system UI font.
- Each stack names only its own region's fonts, so a Han character takes Chinese, Taiwanese or Japanese form as its reader expects. The smoke test checks that.
- Why not web fonts: measured on this site's own pages, Noto Sans CJK through `next/font` (weights 400 and 700) cost 196 KiB (ko) to 837 KiB (zh-TW) of font downloads per page, in 11 to 17 files, before any real content. System fonts cost nothing and never swap, so there is no layout shift.
- Never set `font-family` on a component; mark text in another language with `lang` instead (the language switcher does this for each language's own name).
- CJK body text gets more line height (1.75). Korean breaks lines between words (`word-break: keep-all`), Japanese follows its line-breaking rules (`line-break: strict`). Japanese headings and `.phrase` labels break between phrases (`word-break: auto-phrase`), and the room and tier names, written without spaces, only between their words (`Words`, with the words in `src/i18n/word-breaks.ts`), so a narrow phone never shows 「ロイヤルファミリースイー / ト」.

## Space, shape, texture

- Generous whitespace: sections breathe (`py-12` and up), content sits in `Container` (max 72rem).
- Rounded and soft: cards `rounded-2xl`, buttons `rounded-full`, `shadow-soft` (resting) and `shadow-lift` (panels over photos).
- Wood grain (`texture-wood`, a light SVG) is for sand bands such as the footer only. Keep it to one or two places per page.

## Primitives (`src/components/ui/`)

- `Button`, `ButtonLink`: `primary` is the one action per view (book, check availability), `secondary` and `ghost` for the rest. Every size is at least 44 px high.
- `Card`, `Badge`: tone `lagoon` for the top tier's label (its own name, e.g. "Royal Family Suite"), `sand` neutral, `coral` only for truthful scarcity.
- `Price`: takes a tax-inclusive `amount` in its `currency`'s minor unit (the quote's or the booking's, so whole yen for the building) and shows the locale's form with "tax incl." (for yen: ¥12,300 in English and Traditional Chinese, where ¥ reads as yen in Taiwan; ￥12,300 in Japanese; JP¥12,300 in Simplified Chinese and Korean, so it never reads as yuan or won). Optional `unit`: `night` or `total`. It throws on fractions or negatives.
- `AmenityIcon`: decorative; always print the amenity's name next to it.
- `MobileBottomBar`: fixed to the bottom on phones, a labelled region ("Language and booking") with the language switcher left of the page's action. Below 400 px the switcher there shows its globe alone (its label still names the language), so the yen total (written JP¥… in Korean and Simplified Chinese) never runs under Book or Pay at 320 px. The layout renders a default one, named "Language", with the switcher alone, centered and with its language's name at every width (the header shows it only from `md` up). A page that renders its own, with its action (for example, dates, total and "Book"), hides the default automatically.
- `HeroLayout` (`src/components/hero/`): a full-bleed photo with a dark scrim, the headline, a white search panel (the booking steps at step 1, the date picker slot and the primary CTA, anchored `#search`) and a social proof band under it. `deepScrim` (used over the property's own photo) keeps the scrim dark higher up: measured on the brightest pixel behind each line, with the text hidden, at phone to desktop widths in all five languages, the headline stays at 3.4:1 or more and the subtitle at 5.9:1 or more (AA: 3:1 for large text, 4.5:1 otherwise). The photo's `position` keeps its subject in the narrow phone crop. The scrim carries `data-scrim` (`deep` or `light`) for the tests. `sizes` stays `100vw` on purpose, although a phone draws the photo about 2.4 times wider than its screen (the box is at least 36rem tall): a file that wide (the owner's 1700 px hero is 111 KB as AVIF, against 23 KB at 750 px) moved the home page's Lighthouse mobile LCP from about 1.5 s to 2.1–2.4 s, mostly for pixels the crop hides. So the phone hero is a little soft; a phone-shaped crop of the photo (art direction with `getImageProps` and a `<picture>`) would make it sharp for an estimated half of those bytes.

Focus is always visible: a 3 px ring in `lagoon-900`. Inside `.on-dark` (photos, dark bands) the ring turns white.

## Conversion patterns

1. **Above the fold**: the hero photo, a short promise, the three steps, dates and the primary CTA with no scrolling, then social proof right under it. Ratings and quotes come from data only, never hard-coded. With one building, the CTA opens its rooms directly (no results page in between) and the home page shows its rooms as cards; copy speaks of rooms and the building, never of "properties".
2. **Always the real price**: every price is the tax-inclusive total in yen, shown before the guest commits. Never show other currencies or estimates.
3. **Rooms**: large lifestyle photo first, the tier's own name (the top one marked as the top tier), 3 to 5 amenity icons with names, price per night and total. "Only 1 left" only when one unit is left and another was taken (TheHotel's `scarce`; the site's `scarcityThreshold` is 1), never as standing decoration: a one-unit listing never shows it.
4. **Three steps at most**: dates, then room, then guest details and payment. On phones the bottom bar keeps dates, total and the Book button in reach.
5. **Trust**: the language switcher on every page, the guest's own language for policies and confirmations, prices stated as tax-included, the direct-booking perks named plainly.
6. **Photos**: people living in the space (cooking, the balcony at dusk, the beach in the evening), not empty rooms. The property's own photos (README, Photos) show its real rooms and neighborhood, without people so far; ask the owner for lifestyle shots. Use `next/image` with an honest `sizes`, `preload` only on the hero, and the manifest's `blurDataURL` as the placeholder. Alt text comes from `messages/<locale>/photos.json`, or for the property's own photos from their manifest.
7. **Speed**: aim for a page that is usable within 2 s on a phone. No web fonts, no third-party scripts, images sized per device, as little client JavaScript as possible (keep components on the server unless they need state).
