# 3. Functions and control flow

**Intent:** Every way through a function is a case that somebody has to think of when they change it. Where the ways can no longer be counted, changes are guesses.

Take the ten most complex functions from the inventory and read them completely. The questions are about those; the rest only if something stands out.

## One job

- [ ] Can the function be described without listing steps? If not, do the steps have names, as functions or at least as clear blocks?
- [ ] Do rules, database calls, wording and the building of an answer alternate, so that a rule can't be read by itself?
- [ ] Which part of it would one like to test alone and can't?
- [ ] Is the length a problem, or is it a plain sequence that would only be scattered by splitting it? Say which.

## Ways through

- [ ] Are special cases dealt with first and left early, or does the main path hide in the innermost block?
- [ ] For long conditions, does a name say what they mean? Can one tell by reading that no case is missing?
- [ ] For nested ternaries, above all in JSX: which of them needs a second reading? A chain that reads like a table is fine.
- [ ] Where a decision depends on a role, status, category or language, does a new value cause a compile error, as in `ROLES` in `src/lib/roles.ts` and `manageableActionWhere()`, or does it quietly fall into the last branch?
- [ ] Are variables changed over long distances, so that their value depends on which of the blocks above has run?

## Parameters

- [ ] Can a call be read without opening the function? Look at several strings or optional values in a row, and at `true` or `null` as an argument.
- [ ] Does a yes/no parameter turn one function into two?
- [ ] Does the usual order (language, chapter, then the subject) hold, and is it known where it doesn't?

## Order that matters

- [ ] Where the sequence is part of the correctness (check before write, lock before read, mark before send, answer before slow work), does the code say so? Would a tidy-up that swaps two lines fail a test?
- [ ] Does one line depend on the side effect of another that doesn't look like it has one?
