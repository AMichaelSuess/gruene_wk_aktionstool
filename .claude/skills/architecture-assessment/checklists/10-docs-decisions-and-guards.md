# 10. Docs, decisions and guards

**Intent:** The next change will be made by somebody, or by a coding agent, who believes what the docs say. Wrong docs are worse than none, a decision without its reason is either obeyed forever or undone by accident, and a guard that no longer covers its subject gives false confidence.

## Docs and code

- [ ] Take the statements about structure in `CLAUDE.md` one by one: folders, routes, modules, order of steps, "only here", "never". Which are no longer true? Which sections contradict each other?
- [ ] Do the paths, functions and scripts named in `docs/`, in comments and in `prisma/schema.prisma` still exist?
- [ ] Which documents describe a former state (setup, deployment, plans), and does the first screen say so? Would removing them be better?
- [ ] `CLAUDE.md` is read with every task of an agent. Which parts could move to a document that is read when needed, and which rules are so important that they should be a test instead of a sentence?
- [ ] Is there a short overview from which a new maintainer understands the app in an hour?

## Decisions

- [ ] List the structural decisions found on the way through the other sets. For each: where is it written, with a reason, and with a condition for looking at it again?
- [ ] Which important ones are written nowhere? Candidates are choices that a newcomer would question first.
- [ ] Does `docs/planning/multi-tenancy.md` separate what is built from what is planned? Is it still a plan, or the documentation of the current state?
- [ ] Does the app still get work that only makes sense if the rewrite in `docs/planning/rewrite.md` never comes, or the other way around? Is it known which of the two is the assumption at the moment?

## Guards

Rules checked by ESLint or a test don't need checking by hand. Check the guard:

- [ ] For each guard, what does it promise in the docs, and what does it look at: which folders, which file types, which spellings? Start with `eslint.config.mjs`, `route-access.test.ts`, `isolation-list.test.ts`, `chapter-db.test.ts`, `route-links.test.ts`, `german-names.test.ts`, `migrations.test.ts`, `manage-page-header.test.ts`, `field-errors.test.ts` and `csp-header.test.ts` below `src/__tests__/`.
- [ ] In a later block of the ESLint configuration, a rule replaces the earlier one for the same files. Does every folder really get the full set of restrictions? `npx eslint --print-config <file>` shows it.
- [ ] Are the exceptions of each guard explained, still needed, and as narrow as possible?
- [ ] Could a guard pass because it finds nothing, for example after a folder was renamed? Which ones check that they found something?
- [ ] Which structural rule was broken in the last months (`git log --grep='^fix'`), and would a guard have been cheaper than the sentence that was there?
