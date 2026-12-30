# 4. Domain model and vocabulary

**Intent:** The model in `prisma/schema.prisma` decides which mistakes are possible at all. It should make wrong states hard to store, give every rule an owner, and use one word per concept from the database to the page, so that nobody has to translate in their head.

## What the model allows

- [ ] For each status (`ActionStatus`, `ChapterStatus`, `Membership.active`): which changes are allowed, and is there one place that says so? Who else writes the field?
- [ ] Which rules hold only because every writer remembers them (an action in the past, a full action, the last admin of a chapter)? Which of these could the database or a type enforce?
- [ ] An account (`User`) exists once and has memberships per chapter. Is it clear for every field on which side it belongs, and does code that writes both keep them consistent?
- [ ] Where does the same fact exist twice, such as counts, names or snapshots? Which copy wins, and is that intended, as with `ActionStatistic`?
- [ ] Which optional fields mean "not known", "not chosen", "not yet" or "does not apply"? Does the code tell these apart?

## Life cycles

- [ ] Follow a signup from the form to its deletion, and an account from creation to deletion. Does each step have one owner, and does it say what happens to everything that hangs on the row?
- [ ] Do the rules for deleting agree between the schema (`onDelete`), the clean-up jobs, `src/lib/delete-account.ts` and `src/lib/delete-chapter.ts`?
- [ ] There are separate tables for login links, account links and links to choose a password, so that none can do the job of another. Does the code keep them apart as strictly?

## Words

- [ ] Take ten central terms from `docs/glossary.md` and follow them through schema, routes, `src/lib/`, pages and message keys. Does the same concept keep its name, and does one name stand for one concept?
- [ ] Which newer concepts are missing in the glossary?
- [ ] Do pairs that sound alike stay distinct: cancel and unsubscribe, account and membership, chapter and platform, admin and platform admin?

## Naming schemes

- [ ] Can the path of a page, the route behind it and the file with its logic be guessed from each other?
- [ ] Do files in `src/lib/` and `src/components/` follow a scheme that tells what is inside, and are exceptions rare enough to be noticed?
- [ ] Do columns, API fields and form fields have the same names, so that no mapping is needed? Where there is one, what is it for?
