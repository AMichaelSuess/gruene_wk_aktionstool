# 9. Types and habits

**Intent:** Somebody who has read three files should be able to predict the fourth. And where the compiler was told to look away, somebody should have looked instead.

## Overruled types

- [ ] Read every `as unknown as` and `as never` from the inventory. What is claimed, why can't it be expressed, and what would notice if it stopped being true, for example after an upgrade?
- [ ] Which `as` turns data from outside (JSON, storage, form values, parameters) into a type without a check? Is it safe to trust the source?
- [ ] Which `!` rests on something that is not visible in the same function?
- [ ] `readJson<T>()` believes the caller. Does the named type always belong to the route that was called, and does the page look at `res.ok` first?
- [ ] Are optional fields used where a union of clear cases would rule out impossible combinations?

## The same thing in the same way

- [ ] Compare how neighboring files do an everyday task: loading a list, saving a form, confirming a deletion, showing an error, checking a role, formatting a date. Where are there two ways, and which one is the newer?
- [ ] Is an improvement that was made once (a helper, a wrapper, a hook) used in the older places, too? If not, is the old way still harmless?
- [ ] Are functions, components and types written in the same style where it affects reading: declared or assigned, props inline or named, order within a file?
- [ ] Which conventions in `CLAUDE.md` does the code no longer follow? Is the code wrong, or the convention outdated?

## Tests as code

- [ ] Does a test show at a glance what is special about its case, or is that hidden in shared fixtures and helpers?
- [ ] Are the helpers in `src/__tests__/` and `e2e/` used, or are there private copies of them?

## React

- [ ] Are effects used for things that could be calculated while rendering or done in the handler of a click?
- [ ] Do lists use a stable key, and does state that belongs to one entry follow it when the list changes?
- [ ] Is a value from the server copied into local state, and is it clear which of the two counts afterwards?
