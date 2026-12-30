# 1. What is tested where

**Intent:** Each risk should be tested where it can be seen, and as cheaply as that allows. A mistake in a query is invisible to a mock, and a rounding rule doesn't need a browser.

## The picture

- [ ] Which layers exist, how many tests does each have and how long does each take? Does `CLAUDE.md` describe the same picture?
- [ ] Which kinds of mistakes can only one layer notice? If that layer is skipped in some place (Docker build, a hurried commit), what gets through there?
- [ ] Is it clear to a newcomer, person or coding agent, which kind of test a new route, page, email, setting or job needs?

## Fit

- [ ] Pure calculations and texts (dates, labels, Excel parsing, filters, IDs, errors): are they tested directly, or only through a page?
- [ ] Route handlers with a mocked database: which of them have their risk in the query itself (filters, counting, transactions, uniqueness) and would need a real one?
- [ ] Apart from Playwright, only the isolation test uses a real database. What does it prove beyond the separation of chapters, and is anything credited to it that it doesn't check?
- [ ] React components have no tests of their own, only recorded pages and browser tests. Is there logic in components (selection, filters, forms with several states, upload preview) that neither really reaches? Would moving it into a function be simpler than adding a component layer?
- [ ] `src/proxy.ts` decides on hosts, languages, access and headers for every request. Is it tested as a whole or in parts, and does the order of its rules matter somewhere without a test?
- [ ] Scripts for emergencies and setup (`prisma/login-link.ts`, `prisma/bootstrap.ts`, `prisma/platform-admin.ts`, `prisma/delete-chapter.ts`, `prisma/check-settings.ts`): is any of them ever run by a test, bundled as in the image?

## Balance

- [ ] Is the same thing checked in three layers while something next to it is checked in none?
- [ ] Is there a slow test whose job a fast one could do, or a fast one that only repeats what the compiler guarantees?
