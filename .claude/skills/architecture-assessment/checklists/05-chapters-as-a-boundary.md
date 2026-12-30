# 5. Chapters as a boundary

**Intent:** One app serves several chapters, and nobody may ever see the volunteers of another one. The separation should come from the structure, so that forgetting something leads to an error, not to a leak. Whether an attacker can get through is the question of the security assessment; this one asks whether the boundary is easy to keep.

## The scoped client

- [ ] What does `scopeArgs()` in `src/lib/chapter-db.ts` refuse, and what does it let pass without a word? Think of nested writes, relations over several steps, new operations after a Prisma upgrade.
- [ ] Read the reason behind each entry of `MAY_USE_UNSCOPED_DATABASE` in `eslint.config.mjs`. Is it still true for everything in that file today? Do whole folders in the list cover more than they need to?
- [ ] In the files on that list, how does a reader see that a query on a table with a `chapterId` names the chapter? Would a review notice one that doesn't?
- [ ] Functions in `src/lib/` get `db` as a parameter. Can a caller pass the wrong client, and would the types object?

## Which chapter is meant

- [ ] The host of the request decides, through `currentChapterId()`. Is there code that takes the chapter from somewhere else, and is that right there?
- [ ] Code without a request (jobs, scripts, work after the response) has to name the chapter. What happens if it doesn't: an error, or the first chapter? Look at every use of `FIRST_CHAPTER_ID` outside of tests and setup.
- [ ] Is anything kept between requests (caches, counters, module variables) without the chapter in its key? Is that intended each time?
- [ ] Which places still assume that there is only one chapter, in wording, in links, in defaults?

## Across chapters on purpose

- [ ] Accounts, platform admins and jobs cross the boundary. Is each crossing in a place whose name or comment says so?
- [ ] The routes below `src/app/api/platform/` must not return data about volunteers. Does the structure help with that, or only attention?
- [ ] Draft and archived chapters are partly closed. Is it decided in one place what still works, and would a new page or route be open or closed by default?

## Growing

- [ ] Go through adding a table that belongs to a chapter. Which steps are needed (key, foreign keys, `CHAPTER_MODELS`, isolation test, deleting a chapter), and which of them would nobody miss until it is too late?
- [ ] "Left out for now" in `docs/planning/multi-tenancy.md` names a condition for each item. Has one been met?
