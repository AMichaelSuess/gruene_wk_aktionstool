# Theme `emerald`: Leipzig OBM-Kampagne 2027

Activated with the design "Kampagne Leipzig 2027" in the settings of a chapter. Based on the design brief and the campaign manual ("Personenkampagne Manual", 2 Nov 2026) for the campaign of the Leipzig mayoral candidate in 2027 ("Einer wie Leipzig", agency: zitronengrau). Token mechanics and the shared component patterns are in [theming.md](theming.md).

---

## 1. Design idea

The campaign look is calm and confident: deep emerald surfaces, a fresh yellow-green and a soft pink as accents, very wide and heavy headlines, and a row of arrows ("chevrons") as the key visual. The app adapts it for a working tool:

| Campaign element | In the app |
|---|---|
| Emerald backgrounds, dark emerald website menu | Campaign hero on the start page, dark emerald header on all other pages and footer (`chrome`), emerald buttons (`primary`) |
| Website header: arrows in the lighter emerald on emerald, photo with yellow-green arrows | Campaign hero on the start page, with optional photo |
| Yellow-green on emerald | Lime wordmark, lime active nav link |
| Pink pill button, yellow-green on hover | Pink pill "Jetzt anmelden" on the dark selection bar (`cta`), yellow-green on hover |
| Wide grotesque "Obviously" (website: Archivo) | Archivo as on the campaign website: 115 % width and weight 900 for headings, 112 % for body text |
| Sentence case, no hard frames | No uppercase, 1 px light borders, rounded corners, soft shadows |

---

## 2. Color palette

Values are the official hex codes from the campaign manual (page "Farbwerte").

| Brief name | Value | Brief usage | Tokens |
|---|---|---|---|
| "Weiß" (white) | `#FFFFFF` | Text on photos and dark backgrounds, background | `white`, card surfaces |
| "Gelbgrün" (yellow-green) | `#C8DA20` | Arrow element, backgrounds | `accent`, `warning`, `highlight`, `cta-hover`, `focus-chrome`, `focus-bar` |
| Emerald | `#003C40` | Backgrounds | `primary`, `focus` |
| Emerald, lighter | `#004C50` | Arrow element on emerald | `primary-hover`, `success` |
| Emerald, darker | `#002D2D` | Text, website menu | `chrome`, `ink`, `bar`, `cta-ink`, `highlight-ink` |
| "Rosa" (pink) | `#FFD2E8` | Text, backgrounds | `cta` (hover yellow-green `#C8DA20`, as on the website) |

Additions that are not in the brief:

| Token | Value | Why |
|---|---|---|
| `canvas` | `#F5F8F7` | Very light emerald tint, so white cards stand out without hard borders |
| `muted` | `#E8F0EF` | Table headers |
| `line` | `#C9D7D6` | Subtle container borders |
| `line-strong` | `#5C7A7C` | Form controls need ≥ 3:1 contrast against white (WCAG 1.4.11) |
| `danger` | `#B4004E` | Deep raspberry, related to the pink; about 7:1 on white |
| `info` | `#00677F` | Teal, distinguishable from the emerald |

### Contrast rules

- Yellow-green and pink are **never text on white** (about 1.5:1). Use them as fills or as text on emerald.
- Text on yellow-green and pink is dark emerald (`#002D2D`).
- Emerald and dark emerald on white, and white on either, are well above 7:1.

---

## 3. Typography

The campaign typeface is **Obviously** (OH no Type Co, commercial): Regular for body text, Black for H1, Bold for H2. The campaign website uses **Archivo** instead (SIL Open Font License), a variable font with weight 100–900 and width 62–125 %, and the app follows the website. It is self-hosted in `public/fonts/` with its license in `Archivo-OFL.txt`.

| Role | Setting |
|---|---|
| H1–H6, `font-headline` (wordmark, hero title, CTA label) | Archivo, width 115 %, weight 900, letter spacing −0.01em |
| Body | Archivo, width 112 % (`--t-body-stretch`), 400/700 |
| Labels, buttons, badges | Sentence case (`case-ui` = `none`), no letter spacing |

The widths are the website's values. Body text is slightly wide like on the website, but not at the headline width: the wide cut is harder to read in long text, especially for older volunteers.

To switch to Obviously later, add its `@font-face` rules and put `"Obviously"` first in `--t-font-headline` (and `--t-font-sans` if wanted).

---

## 4. Shape

- **Borders:** `border-ui` = 1 px in `line` (light) or `line-strong` (controls). No thick rules (`*-ui-thick` = 0). Badges have no border.
- **Radius:** cards 1.25rem, inputs 0.875rem, checkboxes 0.375rem; buttons, badges, filter chips, segmented controls and choices are fully rounded (pill), like every button on the campaign website. No square shapes in this theme.
- **Focus:** 3 px emerald outline with a 2 px offset. On the dark header, footer, campaign hero and selection bar the outline is yellow-green (`focus-chrome`, `focus-bar`), as on the website; emerald would be invisible there.

---

## 5. Elevation and interaction

Soft, emerald-tinted shadows (`rgb(0 45 45 / …)`) replace the hard offsets. Elements do not move on hover (`press*` = 0), so hover has to be visible in color: buttons and sidebar items fill yellow-green with dark emerald text, as on the campaign website (`hover`, `hover-primary`), danger buttons turn a darker raspberry (`#8A003C`), clickable cards get the stronger `line-strong` border. Filter chips are pills like the buttons; they differ by their size, normal weight, thin line, icon and check mark.

A selected action card gets a 2 px emerald ring on top of its 1 px border (`shadow-ui-selected`), so the selection is as obvious as in the brutalist theme.

---

## 6. Signature elements

- **Wordmark instead of logo:** the theme has no logo image. The organisation name is set in the headline font in yellow-green on the dark header and on the campaign hero. Add image paths to `logo` in `src/lib/theme.ts` to use a logo instead.
- **Campaign hero:** on the start page a 16rem high emerald area replaces the header ([`CampaignHero.tsx`](../../src/components/CampaignHero.tsx), switched in [`PublicHeader.tsx`](../../src/app/[locale]/(public)/PublicHeader.tsx)). Wordmark, "Wahlkampfaktionen" and the menu sit on top, the headline and a short text below. Behind them runs a lattice of 45° arrows in the lighter emerald, bleeding off the top and bottom edge as the manual asks. From 1024 px width the campaign photo ([`public/themes/emerald/hero.jpg`](../../public/themes/emerald/hero.jpg), a crop of the website header from the campaign manual; usage rights cleared) sits flush with the right screen edge; the manual reserves yellow-green arrows for photos. The hero is not sticky, so on the start page only the filter bar sticks to the top (`top-0` instead of `top-[52px]`). Headline and text belong to the theme, in German and English (`EMERALD_TEXTS` in [`src/lib/theme-texts.ts`](../../src/lib/theme-texts.ts)). All other public pages, the dashboard and the admin area keep the plain dark emerald header.
- **Photo and arrow lattice:** photo and lattice are configured together in `hero` of the theme in `src/lib/theme.ts`. The lattice is measured from the photo (640 × 328 px; period 262 px, horizontal band width 124 px, centre-line tip at x = 124.5, y = 143.5), so the emerald arrows continue the photo's yellow-green arrows seamlessly. A different photo needs newly measured values. The photo is only 640 px wide and looks slightly soft on high-density screens. With a cut-out photo the yellow-green arrows could be drawn in the same lattice instead, which would work for any photo.
- **Dark selection bar:** the sticky "N Aktionen ausgewählt" bar is dark emerald, so the pink pill button reads like the campaign website's call to action.
- **Map markers:** emerald pins with a yellow-green dot.
- **Emails:** dark emerald header without logo, yellow-green subtitle, rounded cards without shadows, emerald footer with pink links.

---

## 7. Open points

- Obviously web font: low priority, because the campaign website uses Archivo as well. The manual names it as an Adobe Font; Adobe Fonts serves web fonts from its own CDN, which conflicts with self-hosting fonts for DSGVO reasons, so a separate web license would be needed.
- Whether the KV Leipzig logo should appear in the header instead of the wordmark.
- Campaign photo in full resolution, ideally cut out (agency: zitronengrau): sharper on high-density screens, and with a cut-out the yellow-green arrows could be drawn in the lattice, which would work for any photo.
- Native browser checkboxes and the date picker are only partly themed (color via `accent-primary`).

---

*Source: the `:root[data-theme="emerald"]` block in `src/app/globals.css` and the `emerald` entry in `src/lib/theme.ts`. Design brief: "Design OBM-Kampagne 2027" (PDF).*
