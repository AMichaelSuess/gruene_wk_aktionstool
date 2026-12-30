# 2. Names

**Intent:** Names are what most readers go by. A name that promises something else than the code does is more dangerous than one that says nothing. The scheme of file names and the shared vocabulary belong to the architecture assessment.

## Promises

- [ ] Do functions that sound like a question or a lookup (`is…`, `has…`, `find…`, `read…`, `get…`) only answer? Which ones also write, send, lock or throw?
- [ ] Does the name tell whether a missing thing leads to `null`, an error or an empty list? Is that the same for similar functions?
- [ ] For functions that touch many people or can't be undone (delete, anonymize, send to everyone), does the call alone show how far it reaches?
- [ ] Are names still right after the function or its return value changed? Check a few that were changed often.

## Values

- [ ] Can one tell raw from checked, stored from shown, and secret from harmless: a token and its hash, a typed address and a normalized one, an email address and a full name?
- [ ] Do numbers carry their unit (minutes, hours, days, milliseconds, bytes), and do dates tell whether they are a day in Berlin or a point in time?
- [ ] Do yes/no names avoid negation, and can they be read aloud inside of an `if`?
- [ ] Is an ID recognizable as the ID of what? Where two IDs are passed next to each other, could they be swapped unnoticed?

## Scope

- [ ] Are short names (`db`, `tx`, `t`, `s`, `r`) used the same way everywhere and only over a few lines?
- [ ] Does one name stand for two things in the same file, for example the `t` of the translator and of a team?
- [ ] Are there several verbs for the same thing (load, get, read, find, look up) without a difference in meaning?
- [ ] Do props, form fields and handlers of similar components have the same names?
