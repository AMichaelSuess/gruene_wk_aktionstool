# Theming

The app ships with several visual themes. Components never hard-code a look: they use **semantic design tokens** (`bg-primary`, `border-line`, `rounded-card`, `shadow-ui`, `case-ui`, …), and each theme assigns its own values to those tokens.

| Theme | Look | Description |
|---|---|---|
| `brutalist` (default) | Square, 2 px black borders, hard offset shadows, uppercase labels | [theme-brutalist.md](theme-brutalist.md) |
| `emerald` | Rounded, soft shadows, wide grotesque type, campaign hero with arrows | [theme-emerald.md](theme-emerald.md) |

This document covers the mechanism, the token reference and the component patterns shared by all themes. The theme documents describe each theme's look and values.

---

## 1. How it works

```
Chapter.theme                        (database, "Design" in the settings of a chapter)
        │
        ▼
src/lib/theme.ts                     themeConfig(name) → logo, campaign hero, map marker, email colors
        │
        ▼
src/app/[locale]/layout.tsx                   <html data-theme={chapter.theme}>, passes it on via ChapterProvider
        │
        ▼
src/app/globals.css                  :root { --t-* }                      ← brutalist values (default)
                                     :root[data-theme="emerald"] { --t-* } ← emerald values
                                     @theme inline { --color-primary: var(--t-primary); … }
        │
        ▼
Components                           bg-primary, border-ui, rounded-card, shadow-ui, case-ui, …
```

- **Read at runtime.** The theme is a setting of the chapter; a change applies from the next page load. An empty setting uses `NEXT_PUBLIC_THEME` as the platform default, then `brutalist`. Client components get it with `themeConfig(useChapter().theme)`.
- **CSS tokens** live in [`src/app/globals.css`](../../src/app/globals.css). Every visual decision is a `--t-*` variable. The `@theme inline` block maps them to Tailwind utilities.
- **Non-CSS settings** live in [`src/lib/theme.ts`](../../src/lib/theme.ts): logo images (or a text wordmark), the campaign hero on the start page, map marker colors and the email palette.
- **Emails** cannot use CSS variables, so [`src/lib/email-templates.ts`](../../src/lib/email-templates.ts) reads literal values from `theme.email`.

---

## 2. Token reference

### 2.1 Colors

| Utility suffix | Variable | Role | brutalist | emerald |
|---|---|---|---|---|
| `primary` | `--t-primary` | CTA buttons, active states, headings | `#005538` | `#003C40` |
| `primary-hover` | `--t-primary-hover` | Hover of primary fills | `#006644` | `#004C50` |
| `chrome` | `--t-chrome` | Header and footer background | `#005538` | `#002D2D` |
| `accent` | `--t-accent` | Highlight text on chrome (active nav, wordmark) | `#FFF17A` | `#C8DA20` |
| `cta` / `cta-ink` / `cta-hover` | `--t-cta*` | Main public call to action ("Jetzt anmelden") | `#005538` / `#FFF` / `#006644` | `#FFD2E8` / `#002D2D` / `#C8DA20` |
| `bar` / `bar-ink` | `--t-bar*` | Sticky selection bar on the public page | `#FFF` / `#000` | `#002D2D` / `#FFF` |
| `hover` | `--t-hover` | Hover fill of white or transparent clickables (secondary, outline, action, ghost buttons, nav items) | `#FFFFFF` (unchanged) | `#C8DA20` |
| `hover-primary` / `hover-primary-ink` | `--t-hover-primary*` | Hover fill and text of primary buttons | `#005538` / `#FFF` (unchanged) | `#C8DA20` / `#002D2D` |
| `hover-danger` | `--t-hover-danger` | Hover fill of danger buttons | `#E6007E` (unchanged) | `#8A003C` |
| `hover-chip` / `hover-chip-ink` | `--t-hover-chip*` | Hover fill and text of filter chips and the list/map toggle | `#000000` / `#FFF` | `#C8DA20` / `#002D2D` |
| `ink` | `--t-ink` | Body text, dark fills | `#000000` | `#002D2D` |
| `line` | `--t-line` | Container borders and dividers | `#000000` | `#C9D7D6` |
| `line-strong` | `--t-line-strong` | Borders of form controls and clickable chips (≥ 3:1 against white) | `#000000` | `#5C7A7C` |
| `focus` | `--t-focus` | Focus outline | `#000000` | `#003C40` |
| — (`focus-chrome`) | `--t-focus-chrome` | Focus outline inside header, footer and campaign hero | `#000000` | `#C8DA20` |
| — (`focus-bar`) | `--t-focus-bar` | Focus outline inside the selection bar | `#000000` | `#C8DA20` |
| `canvas` | `--t-canvas` | Page background | `#FFFFFF` | `#F5F8F7` |
| `muted` | `--t-muted` | Table headers, subtle fills | `#F5F1E9` | `#E8F0EF` |
| `warning` | `--t-warning` | "Geändert" badge | `#FFF17A` | `#C8DA20` |
| `danger` | `--t-danger` | Danger buttons, errors, "Abgesagt" | `#E6007E` | `#B4004E` |
| `info` | `--t-info` | Info badges and hints | `#0BA1DD` | `#00677F` |
| `success` | `--t-success` | Progress bars, drop zones | `#008939` | `#004C50` |
| `highlight` / `highlight-ink` | `--t-highlight*` | Secondary progress bars and their text | `#8ABD24` / `#FFF` | `#C8DA20` / `#002D2D` |
| `development`, `staging` / `environment-ink` | `--t-development`, `--t-staging`, `--t-environment-ink` | Bar outside production (`EnvironmentBar`) and its text, the same in every theme on purpose | `#FFD600`, `#E67E22` / `#000` | `#FFD600`, `#E67E22` / `#000` |

Use them with any color utility: `bg-primary`, `text-ink`, `border-line-strong`, `divide-line`, `outline-focus`, `accent-primary`, `stroke-accent`, opacity modifiers such as `bg-ink/60`.

`white`, `gray-*`, `red-*` and `green-*` are shared neutrals with the same values in every theme.

### 2.2 Typography

| Token | Variable | brutalist | emerald |
|---|---|---|---|
| `font-sans` (body) | `--t-font-sans` | DM Sans | Archivo |
| `font-sans` width | `--t-body-stretch` | normal | `112%` |
| `font-headline` | `--t-font-headline` | "GrueneType Neue" | Archivo, 115 % width, weight 900 |
| `case-ui` | `--t-case` | `uppercase` | `none` |
| `tracking-ui` | `--t-tracking` | `0.025em` | `0` |
| — (h1–h6) | `--t-heading-tracking`, `--t-headline-stretch` | `0.02em`, normal | `-0.01em`, `115%` |

`h1`–`h6` get the headline font, `--t-case` and `--t-heading-tracking` from a global rule. That rule is unlayered, so it beats Tailwind utilities on headings. In emerald a second unlayered rule sets weight 900 and the heading tracking on `h1`–`h6` and on every `.font-headline` element, so `font-bold` there has no effect.

### 2.3 Shape

| Utility | Variable | Use | brutalist | emerald |
|---|---|---|---|---|
| `border-ui` | `--t-border` | Default border width (also `border-t-ui`, `-b-`, `-l-`, `-r-`, `divide-y-ui`) | `2px` | `1px` |
| `border-t-ui-thick`, `border-b-ui-thick` | `--t-border-thick` | Header/footer and bottom-sheet edges | `3px` | `0` |
| `border-badge` | `--t-border-badge` | Badges and chips | `1px` | `0` |
| `rounded-card` | `--t-radius-card` | Cards, panels, dialogs, tables | `0` | `1rem` |
| `rounded-control` | `--t-radius-control` | Inputs, selects | `0` | `0.5rem` |
| `rounded-button` | `--t-radius-button` | Buttons, nav items, filter chips, segmented toggles | `0` | pill |
| `rounded-badge` | `--t-radius-badge` | Badges | `0` | pill |

### 2.4 Elevation and interaction

| Utility | Use | brutalist | emerald |
|---|---|---|---|
| `shadow-ui-sm` | Hover state, active nav item | `2px 2px 0 #000` | soft, small |
| `shadow-ui` | Cards, and interactive elements at rest | `4px 4px 0 #000` | soft |
| `shadow-ui-lg` | Elevated cards (login) | `6px 6px 0 #000` | soft, larger |
| `shadow-ui-xl` | Dialogs | `8px 8px 0 #000` | soft, largest |
| `shadow-ui-brand`, `-brand-sm`, `-brand-lg` | Outline button, public confirmation cards | brand-colored offset | soft |
| `shadow-ui-selected` | Selected clickable card | `4px 4px 0 #005538` | 2 px emerald ring + soft shadow |
| `shadow-ui-up` | Bottom sheets (negative Y) | `0 -4px 0 #000` | soft, upward |
| `shadow-ui-warning` | Warning boxes | `3px 3px 0 #ca8a04` | soft |
| `press-sm`, `press`, `press-none` | "Pressed" translate on hover/active/disabled | `2px` / `4px` / none | no movement |

The press utilities exist so the brutalist "push the button down" effect can be switched off per theme. Always pair `hover:shadow-ui-sm` with `hover:press-sm` and `active:shadow-none` with `active:press`.

Themes without the press effect need another clear hover signal, so every clickable also gets a hover fill: `hover:bg-hover` on white or transparent elements, `hover:bg-hover-primary hover:text-hover-primary-ink` on primary fills, `hover:bg-hover-danger` on danger fills (on `<button>` with `enabled:` in front, so disabled buttons stay unchanged). In brutalist the fills equal the resting colors; in emerald they turn Gelbgrün like the campaign website's buttons. Clickable cards get `hover:border-line-strong`. Exception: a selected toggle (active filter chip, `Button variant="primary"` with `aria-pressed`) keeps its fill on hover, so a click shows its result immediately.

---

## 3. Writing UI

### Rules

1. **Only use tokens for anything theme-specific.** No hex colors, no `border-black`, no `border-2`, no `uppercase`, no `rounded-*` sizes, no arbitrary `shadow-[…]`.
2. **Pick the role, not the look.** A container border is `border-line`. A form control border is `border-line-strong`. A header is `bg-chrome`, not `bg-primary`.
3. **Every bordered surface needs a radius token** (`rounded-card`, `rounded-control`, `rounded-button` or `rounded-badge`). It is `0` in brutalist, so forgetting it only shows up in other themes.
4. **Check both themes.** Switch "Design" under "Kreisverbände" → "Verwalten" on the dev server before considering UI work done.
5. **Contrast.** Light accents (`accent`, `warning`, `highlight`, `cta` in emerald) are backgrounds or text on dark surfaces only, never text on white. Text on them uses `ink`, `cta-ink` or `highlight-ink`.
6. **Sticky at the top.** Development and staging have a bar above every page. Whatever sticks to the top adds its height to the offset: `top-(--env-bar)`, `top-[calc(4rem_+_var(--env-bar))]`; full-height pages use `min-h-[calc(100vh_-_var(--env-bar))]`. In production `--env-bar` is `0px`.
7. **Target audience.** Many volunteers are older and less tech-savvy. Keep labels clear, controls large (`min-h-[44px]` for touch targets) and focus outlines visible.
8. **Dark surfaces set their focus color.** Put `focus-chrome` on any `bg-chrome` header or footer (and on the campaign hero), `focus-bar` on the selection bar. The default focus color would be invisible there in emerald.

### Component patterns

These are the class strings the shared components use (see `src/components/ui/`).

**Button** — base, applied to every variant:
```
inline-flex items-center rounded-button justify-center font-bold case-ui tracking-ui transition-all
focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus
disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:press-none
```

| Variant | Classes |
|---|---|
| `primary` | `bg-primary text-white border-ui border-line shadow-ui hover:shadow-ui-sm hover:press-sm enabled:hover:bg-hover-primary enabled:hover:text-hover-primary-ink active:shadow-none active:press` |
| `secondary` | `bg-white text-ink border-ui border-line-strong shadow-ui hover:shadow-ui-sm hover:press-sm enabled:hover:bg-hover active:shadow-none active:press` |
| `danger` | `bg-danger text-white border-ui border-line shadow-ui hover:shadow-ui-sm hover:press-sm enabled:hover:bg-hover-danger active:shadow-none active:press` |
| `outline` | `bg-white text-primary border-ui border-primary shadow-ui-brand hover:shadow-ui-brand-sm hover:press-sm enabled:hover:bg-hover active:shadow-none active:press` |
| `action` | `bg-white text-ink border-ui border-line hover:border-primary hover:text-primary enabled:hover:bg-hover` |
| `ghost` | `bg-transparent text-primary border-ui border-transparent hover:border-line hover:shadow-ui enabled:hover:bg-hover` |

Sizes: `sm` `px-3 py-1.5 text-sm` · `md` `px-4 py-2 text-base` · `lg` `px-6 py-3 text-lg`

**Public call to action** (selection bar):
```
rounded-button bg-cta text-cta-ink hover:bg-cta-hover font-headline font-bold case-ui px-6 py-3
border-ui border-line shadow-ui hover:shadow-ui-sm hover:press-sm active:shadow-none active:press
```

**Card:** `bg-white rounded-card border-ui border-line shadow-ui p-4 md:p-6`
**Card title:** `font-headline font-bold text-lg case-ui tracking-ui text-primary`
**Elevated card:** `shadow-ui-lg` instead of `shadow-ui` (or `shadow-ui-brand-lg` on public confirmation pages)
**Clickable card:** `shadow-ui hover:border-line-strong hover:shadow-ui-sm hover:press-sm transition-all`; selected: `border-primary shadow-ui-selected`

**Input / Select:**
```
w-full px-3 py-2 rounded-control border-ui border-line-strong bg-white transition-shadow
focus:outline-none focus-visible:outline-[3px] focus-visible:outline-focus placeholder:text-gray-400
```
Error state: `border-danger` instead of `border-line-strong`; message `mt-1 text-sm font-bold text-danger`.

**Field error** (`src/components/ui/FieldError.tsx`): icon and `text-sm font-bold text-danger` below the field, whose border becomes `border-danger`. Input, Select and Textarea show it for `error` and for everything the browser checks (`required`, `minLength`, `type="email"`, …), in German and instead of the browser's bubble (`useFieldError.ts`). A raw `<input>` with such an attribute has to use the hook too; `src/__tests__/layout/field-errors.test.ts` checks that.

**Form error** (`src/components/ui/FormError.tsx`): `text-sm font-bold text-danger` with `role="alert"`, above the submit button. Every form shows its error with it: no box, no `red-*`.
Label: `text-sm font-bold case-ui tracking-ui text-ink`.

**Badge:** `inline-flex items-center rounded-badge px-2 py-0.5 text-xs font-bold case-ui tracking-ui border-badge border-line` plus one of `bg-gray-100 text-ink` · `bg-primary text-white` · `bg-warning text-ink` · `bg-danger text-white` · `bg-info text-white`.

**Filter chip:** `rounded-button text-xs px-2 py-1 font-bold case-ui tracking-ui border-ui`; active `bg-primary text-white border-line`; idle `bg-white text-ink border-line-strong hover:bg-hover-chip hover:text-hover-chip-ink`.

**Dialog:** `<dialog class="backdrop:bg-ink/60 bg-white rounded-card border-ui border-line shadow-ui-xl p-0 max-w-lg w-full mx-4">`, header divider `border-b-ui border-line`.

**Toast** (`src/components/ui/Toaster.tsx`, built on `sonner` in unstyled mode, mounted in `DashboardShell`): card `rounded-card border-ui border-line bg-white font-sans text-ink shadow-ui-lg overflow-hidden`; a full-height band on the left in the signal color (`bg-success` / `bg-danger` / `bg-info` with a white icon, `bg-warning` with an `ink` icon). Call `toast.success|error|warning|info` from that module; errors and warnings stay 10 s, successes 5 s, and every toast has a close button. Toasts sit bottom right; a bar fixed to the bottom of the screen lifts them above itself with `useToastLift(ref, visible)`. Use toasts for the result of an action in a list (delete, cancel, import, bulk change). A saved form or setting is confirmed with a toast too, whether the page stays open ("Mein Konto") or is left (`warnWithoutMapPoint`). Errors in a form stay inline next to the form.

**Header:** `bg-chrome text-white sticky top-0 z-50 border-b-ui-thick border-line`. Nav links: active `text-accent`, idle `text-white/70 hover:text-white`.
**Footer:** `bg-chrome text-white/70 text-sm border-t-ui-thick border-line`
**Logo:** `<BrandLogo variant="onDark" size={36} />`. It renders nothing when the theme has no logo, so add `wordmarkClass` to the organisation name next to it.
**Campaign hero:** with a `hero` in the theme, `PublicHeader` renders `<CampaignHero />` instead of the header on the start page. Everything that sticks below the header (the filter bar) must handle the missing sticky header.

**Sidebar:** `w-64 shrink-0 bg-white border-r-ui border-line p-4`. Nav item: `flex items-center gap-3 rounded-button px-3 py-2 text-sm font-bold case-ui tracking-ui border-ui transition-colors`; active `bg-primary text-white border-line shadow-ui-sm`; idle `text-ink border-transparent hover:border-line hover:shadow-ui-sm`.

**Bottom sheet:** `fixed bottom-0 inset-x-0 bg-bar border-t-ui-thick border-line shadow-ui-up`.

**Tables:** wrapper `rounded-card border-ui border-line overflow-hidden shadow-ui`, head `bg-muted border-b-ui border-line`, body `divide-y-ui divide-line`.

---

## 4. Adding a theme

1. **CSS:** in `src/app/globals.css`, add a `:root[data-theme="<name>"] { … }` block that sets **every** `--t-*` variable. Copy the `emerald` block as a starting point. A variable you leave out silently falls back to brutalist.
2. **Fonts:** self-host new fonts in `public/fonts/` with an `@font-face` rule. Do not load them from a font CDN, because that is a DSGVO problem. Check the font license.
3. **Theme module:** in `src/lib/theme.ts`, add the name to `THEME_NAMES` and add a `ThemeConfig` entry with logo, hero, map marker and the email palette. A campaign hero needs its texts in `src/lib/theme-texts.ts`: German is required, a language without a translation shows it.
4. **Theme-specific CSS:** put rules beyond tokens (such as heading weights or Leaflet tweaks) under the `[data-theme="<name>"]` selector at the end of `globals.css`.
5. **Docs:** add `docs/design/theme-<name>.md` and a row to the table at the top of this file. Add the value to the `NEXT_PUBLIC_THEME` description in `.env.example` and `docs/deployment/coolify-deployment.md`.
6. **Verify:** build with the new theme and check the public list, map, signup form, login, dashboard, admin overview and one rendered email.

---

## 5. Usage guide for Claude Code

Paste this block into `CLAUDE.md` (or a fork's) so generated UI follows the token system:

```markdown
## Design system: themed tokens

UI is themed (setting of the chapter: brutalist | emerald). See docs/design/theming.md.

- Never hard-code theme-specific styling: no hex colors, border-black, border-2, uppercase,
  rounded-<size> or shadow-[…]. Use tokens instead:
  colors bg-/text-/border-{primary, chrome, accent, cta, ink, line, line-strong, muted,
  warning, danger, info, success, highlight}; border-ui / border-*-ui / border-*-ui-thick /
  border-badge; rounded-{card, control, button, badge}; shadow-ui{-sm,-lg,-xl,-brand,-selected,-up};
  case-ui + tracking-ui for labels; hover:press-sm / active:press with the shadow hover pattern.
- Reuse src/components/ui/ (Button, Card, Input, Select, Badge, Dialog) before writing new markup.
- Header/footer: bg-chrome. Form controls: border-line-strong + rounded-control.
- Light accents (accent, warning, highlight, cta) are never text on white.
- Check UI in both themes.
```

---

*Source: `src/app/globals.css`, `src/lib/theme.ts`, `src/components/ui/`. Last checked against the code on 2026-11-08.*
