# 5. Leftovers and code for the past

**Intent:** Code that no longer does anything still gets read, translated, upgraded and worried about. Code that keeps old links and files working is useful, but only as long as somebody knows what it is for and when it may go.

## Unused

- [ ] Go through the list of exports without users. Is the thing itself unused, or just the word `export`? The second is only worth a line in the report.
- [ ] Is something kept alive only by its test?
- [ ] Are there components, routes, files in `public/`, styles, scripts in `package.json` or packages that nothing uses any more? A route may be called from outside: emails, calendars, embedded pages, scheduled tasks.
- [ ] Are there texts in `messages/` that no code reads? Some keys are put together from parts, so search for the section as well before claiming it. A test compares the languages with each other, not with the code.
- [ ] Are there settings, columns or enum values that are written and never read, or read and never written?
- [ ] Are there parameters or options that every caller sets to the same value?

## Unreachable

- [ ] Are there branches for states that the types, the database or the caller rule out? Is it a deliberate safety net, and does it say so?
- [ ] Is there code that was commented out, or files that are left from a former setup in the repository?

## For the past

- [ ] List the code that exists only for old data, links, files or variable names. Good starting points are `src/lib/ids.ts`, `src/lib/filter-params.ts`, `src/lib/chapter-import.ts`, `src/lib/categories.ts` and `prisma/normalize-signup-emails.ts`, and words such as "former", "legacy" and "from before".
- [ ] For each: does it say what still arrives in the old form, and how one would find out that nothing does any more?
- [ ] Which of them can go now? Think of what is still out there: printed QR codes and calendar entries live longer than saved filters.
- [ ] Is the old form translated once at the edge, or do several places know both?

## For the future

- [ ] Is there code for a case that nobody has yet, and would it be easy to add when the case comes?
