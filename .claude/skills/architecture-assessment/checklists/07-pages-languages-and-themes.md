# 7. Pages, languages and themes

**Intent:** Pages have to work for volunteers and staff, in two languages, in two designs, on the site itself and in a frame on another website. These dimensions should stay independent: a new page, text, language or theme should not require touching all the others.

## Areas

- [ ] The areas `(public)`, `(auth)`, `embed` and `manage` have their own layouts. Does each page live in the area whose rules apply to it (login, menu, frame, texts sent to the browser)?
- [ ] What do the areas share, and what do they repeat? The signup form exists on a page, in a frame and for people with an account: is it one form?
- [ ] Is the split between `src/components/`, `src/components/ui/` and files next to a page predictable?

## Data in pages

- [ ] Pages load data with `fetch` in effects. Is there one way to show loading, failure and "try again", or does each page invent its own? Who sees nothing at all when a request fails?
- [ ] Which pages load the same thing, and do they agree on it?
- [ ] Which pages run in the browser although nothing on them needs it, and which would be simpler if the server handed them their data? A finding only if it costs somebody something.
- [ ] Is state kept in the address, in the browser's storage and in React each for a reason? Do shared links bring people where the sender was?

## Languages

- [ ] Go through adding a third language with `docs/implementation/languages.md`. Is the list of places complete, and which of them would fail loudly if forgotten?
- [ ] Text comes from message files, legal pages, consent texts and theme texts. Is it obvious where a new text goes?
- [ ] Every place has to know whose language counts: the page, the account, the signup, the link, the chapter. Is that decided by a few functions, or again at each place?

## Themes

- [ ] A theme is spread over CSS variables, `src/lib/theme.ts`, `src/lib/theme-texts.ts`, files in `public/themes/` and the schema. Go through adding one with `docs/design/theming.md`: what would be forgotten without a message?
- [ ] Do components ask for the name of the theme, or for what they need from it?
- [ ] Emails and the map can't use the CSS variables and have their own values. What keeps the two in step?

## Embedded pages

- [ ] The frame has special rules in `src/lib/csp.ts`, `next.config.ts` and `src/proxy.ts`. Would a second embeddable page follow them automatically?
- [ ] Does anything on the embedded page depend on cookies, on the login or on the address of the app in a way that a browser blocks in a frame?
