# 12. Types, lint and convention tests

**Intent:** The cheapest test is the one the compiler does. The project has turned many of its rules into types, lint rules and small tests. They should catch real mistakes, have few holes and not get in the way.

## Types

- [ ] Is everything that contains logic covered by `tsc`: tests, E2E, scripts in `prisma/`? What isn't, such as `tools/` and `.github/scripts/`?
- [ ] Where is the compiler told to believe something (`as`, `!`, `unknown` followed by a cast)? Are these at borders where a check at runtime follows?
- [ ] The types of API responses come from the handlers. Is there a response, a job or a stored JSON that escapes this?

## Lint

- [ ] Which rules guard safety rather than style (unscoped database, links without a language, unchecked `any`, hard-coded text)? For each: write a violation in a copy and see whether it is reported in every folder it should cover
- [ ] The exceptions are lists of files in `eslint.config.mjs`. Is each still needed, is its condition met, and does a later block switch off an earlier rule by accident?
- [ ] Which mistakes of recent months could an existing rule have caught that is switched off or only a preset?

## Tests of conventions

- [ ] Names in English, page headers, field errors, links to existing routes, access per route, entry in the isolation test: does each failure say what to do, so that a newcomer or an agent can fix it instead of working around it?
- [ ] Is the easiest way to make such a test green also the right one? Adding a line to a list is quick; would anyone notice a wrong entry?
- [ ] Do word lists and patterns produce false alarms that teach people to ignore or rephrase?
- [ ] Which rules in `CLAUDE.md` are repeated often, and could a check replace the reminder? Which guards protect something that no longer matters?
