# 1. Duplicated knowledge

**Intent:** If one decision is written down in two places, sooner or later only one of them is changed. Look for decisions that exist twice, not for lines that look alike.

Test for every suspicion: if this rule changed tomorrow, would both places have to change? If not, the similarity is harmless.

## Rules

- [ ] Compare the routes for the statistics page and its export. Do they count the same things in the same way, and would a correction in one reach the other?
- [ ] Who counts as full, started, past, cancelled or upcoming? Search for the conditions in routes, jobs, pages and emails, and compare them with the functions meant for this.
- [ ] Which rules about roles are written out where a function from `src/lib/roles.ts` or `src/lib/action-teams.ts` exists?
- [ ] Where a rule exists as a database filter and as a check on a loaded row, what keeps the two equal?
- [ ] Do pages repeat limits, lengths or required fields that `src/lib/validators.ts` already knows?

## Siblings

- [ ] Compare the pages for creating and editing the same thing (actions, users, teams, chapters). What is shared, what was copied, and have the copies started to differ without a reason?
- [ ] Compare the clean-up jobs, the mail jobs, and the kinds of links in emails with each other in the same way.
- [ ] Compare the email templates: is a sentence, a block or a detail of an action built anew in several of them?

## Shapes

- [ ] Are there hand-written types that repeat a Prisma model, a schema in `src/lib/validators.ts` or a response in `src/lib/api.ts`? Would a new field reach them?
- [ ] Are the same lists of columns or fields selected in several queries for the same purpose?
- [ ] Is a helper written again because the existing one was not found? Try the common ones: dates, names, links, reading a body, recognizing a database error.

## Too much unification

- [ ] Is there shared code with switches for each of its callers? Would two simple versions be easier to change?
- [ ] The privacy policy and other legal pages exist once per language on purpose. Is anything else written twice on purpose, and does it say so?
