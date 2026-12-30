# 7. Comments

**Intent:** Many decisions of this project are explained only in comments next to the code. That works as long as the comments are true, are found, and stand where the reason can't be seen from the code.

## Truth

- [ ] For the files with the most changes, read the comments against the code. Which ones describe an earlier version?
- [ ] Do comments that make a claim about another place ("the only one who", "checked in", "like in", "same as") still hold? Follow each one in the critical files.
- [ ] Do the files, functions and tests named in comments exist? This includes `prisma/schema.prisma` and `Dockerfile`.
- [ ] Do comments contain numbers, dates or versions that the code next to them has as well?

## Use

- [ ] Does unusual code say why it is like that: workarounds for a library, an order that matters, a check that seems superfluous, a deliberate omission?
- [ ] Where is a reason missing that one had to look up in the history (`git log -S`, `git blame`) during this assessment? Those places are the most valuable finding of this set.
- [ ] Do comments repeat what the line says, or explain a name that should rather be changed?
- [ ] Is a long explanation repeated in the code, in `CLAUDE.md` and in `docs/`? Which one is the original?
- [ ] For functions with non-obvious behavior (throws, returns `null` for two reasons, must run in a transaction), does the description above them say so?

## Open ends

- [ ] Are there notes about unfinished work, in any wording ("for now", "later", "temporary", "until")? Is the condition still open, and does anybody know about it?
- [ ] Are reasons for exceptions given where a check is switched off or a type is overruled?

German UI texts in comments are quoted, and a test checks the language of comments. Neither needs checking here.
