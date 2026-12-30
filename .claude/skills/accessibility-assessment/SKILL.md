---
name: accessibility-assessment
description: Assess whether everybody can use the app: older and inexperienced people, people who use a keyboard, a screen reader or large text, and people who read German or English. Covers pages, embedded form, map, emails and downloads against WCAG 2.2 AA. Use after larger UI, theme or text changes, before a chapter goes live, or when someone reports that they could not sign up.
---

# Accessibility assessment

**The question:** can everyone who wants to help in a campaign sign up, change their mind and find out where to be, alone and on the first try? That includes people of 75 with a small phone and large text, people who can't use a mouse, people who hear the page instead of seeing it, and people who don't read German.

The second question is the same for experts and admins, who do longer work with more complicated pages.

Read `docs/assessments/method.md` first, it applies in full.

## Borders

| Topic | Belongs to |
|---|---|
| Tests and lint rules that keep barriers from coming back | Here: which guard is missing. How it runs in CI: `qa-assessment` |
| Is a legal text correct and complete? | `privacy-assessment`. Here: can people read it, and do both languages say the same |
| Links and tokens, session length, what an error may reveal | `security-assessment`. Here: does the person understand what happened and what to do next |
| Slow pages | `performance-assessment`. Here: does the page say that it is loading |
| Component structure | `clean-code-assessment` |

The look of a theme is not up for discussion. A color that can't be read is.

## Where to look

Check these before relying on them:

- Pages: `src/app/[locale]/` with the areas `(public)`, `(auth)`, `embed` and `manage`. Each has its own layout; the shell of the internal area is `src/components/DashboardShell.tsx`
- Building blocks: `src/components/ui/`, above all `Input.tsx`, `Dialog.tsx`, `Toaster.tsx`, and `useFieldError.ts`, which replaces the messages of the browser
- The parts volunteers use: `ActionCard.tsx`, `FilterBar.tsx`, `ActionMap.tsx`, `SelectionBar.tsx`, `SignupForm.tsx`, `ContactFields.tsx`, `AddToCalendar.tsx` in `src/components/`
- Colors: the `--t-*` values per theme in `src/app/globals.css`, the shared grays there, and the email colors in `src/lib/theme.ts`
- Texts: `messages/de.json`, `messages/en.json`, `src/lib/error-text.ts`, `src/lib/consent.ts`, `src/lib/theme-texts.ts`, the legal pages under `(public)/privacy` and `(public)/imprint`
- Emails: `src/lib/email-templates.ts`, the text version from `src/lib/plaintext.ts`. Downloads: `src/lib/excel.ts`, `src/lib/calendar.ts`
- Intentions: `docs/design/theming.md`, `docs/design/theme-emerald.md` (contrast rules), `docs/implementation/languages.md`

## Inventory

```bash
# Pages, as the list to work through
find "src/app/[locale]" -name page.tsx | sort

# What assistive technology is told about each page, without starting the app
ls e2e/golden/*.yml e2e/golden/en/*.yml
# Pages without a main heading, and controls without a name
grep -LE 'heading .*\[level=1\]' e2e/golden/*.yml
grep -nE '^\s*- (button|checkbox|link|textbox|combobox|dialog)( \[[^]]*\])*:?$' e2e/golden/*.yml

# Clicks on elements that are not controls (read each hit, buttons show up too)
grep -rn -A12 -E '<(div|span|tr|td|li)$' src/app src/components --include=*.tsx | grep onClick

# Weak text colors
grep -rnE 'text-(gray-[345]00|white/[0-9]+|ink/[0-9]+)' src/app src/components --include=*.tsx

# Both languages complete, legal pages with the same structure
npx vitest run src/__tests__/i18n src/__tests__/config/legal-pages.test.ts
```

The recorded pages in `e2e/golden/` are accessibility trees, so they show names, roles and headings as they reach a screen reader. They are only as new as the last recording, and they say nothing about color, focus, order of keys or announcements.

Contrast is calculated, never judged by eye. State both colors, the theme and the ratio. Text with an opacity is mixed with its background first.

Some answers need the running app (dev server, demo data of the seed): the keyboard, 400% zoom, large text on a phone. A screen reader is best checked by a person. Without one, mark the finding `[UNVERIFIED]` and describe the check in two or three steps.

## Standards as a lens

- WCAG 2.2, level AA. Name the criterion in the finding (for example "1.4.3 Contrast").
- WAI-ARIA Authoring Practices for widgets that HTML doesn't have
- Plain language, for German also the usual rules for "Einfache Sprache"
- ICU message format and BCP 47 language tags

Which law applies to the website of a party chapter (European Accessibility Act, its German implementation, rules for public bodies) is a legal question. Don't answer it. Report whether somebody qualified has.

## Severity in this domain

| Level | Example |
|---|---|
| CRITICAL | A group of people can't sign up or unsubscribe at all, and nobody notices |
| HIGH | A central task works only with luck or help: an error that isn't announced or explained, a control the keyboard can't reach, information that exists only as a color |
| MEDIUM | A detour or a strain: weak contrast in text that matters, a missing heading, an email that reads badly in large text, one language with less content than the other |
| LOW | A rough edge that most people get past without noticing |

The public pages, the login by email link and the emails weigh more than the internal area, and the internal area more than the pages for platform admins.

## Questions

1. [The journeys](checklists/01-journeys.md)
2. [Seeing](checklists/02-seeing.md)
3. [Keyboard and pointer](checklists/03-keyboard-and-pointer.md)
4. [Structure and names](checklists/04-structure-and-names.md)
5. [Forms that forgive](checklists/05-forms.md)
6. [Pages that change](checklists/06-changing-pages.md)
7. [Small screens and large text](checklists/07-small-screens.md)
8. [Plain language](checklists/08-plain-language.md)
9. [Two languages](checklists/09-two-languages.md)
10. [Map, embedded form, emails, downloads](checklists/10-other-surfaces.md)
11. [Keeping it that way](checklists/11-guards.md)

## The report

Two additions to the common structure:

- Right after the verdict, a table of the journeys from the first set, with one column each for keyboard, screen reader, 400% zoom or 320 px, and English: works, works with trouble, blocked, or not checked.
- An appendix with the calculated color pairs per theme.

A barrier in a component of `src/components/ui/` is one finding, with every page it reaches.
