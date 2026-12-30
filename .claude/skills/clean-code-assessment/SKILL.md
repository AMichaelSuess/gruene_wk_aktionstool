---
name: clean-code-assessment
description: Assess how readable and maintainable the code itself is - duplication, names, long or tangled functions, overloaded pages, leftovers, constants, comments, error handling, types and consistent habits. Use for a code quality or maintainability review of the whole codebase, before handing the project to someone else, or to decide what to clean up next. Not for reviewing a single change. Writes a dated report to docs/assessments/code-quality/.
---

# Clean-code assessment

The question: when somebody who has never seen a file has to change it, do they understand it quickly, and does the change do what they think it does?

Harm in this domain means a future change that introduces a mistake nobody notices. Code that looks unusual but is understood at once, and that is changed in one place, is fine.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first, it applies in full.

## Borders

| Neighbor | It owns | This one owns |
|---|---|---|
| architecture | where a responsibility lives, dependencies between modules, naming schemes, the glossary | the code inside a file, single names, repeated blocks |
| qa | which rules lint and types enforce, coverage, test design | the code those rules let through |
| security | what happens if somebody abuses a gap | code so tangled that a gap would not be seen |
| api | consistent answers for the caller | the same handling written differently inside |
| performance | slow code | nothing, unless it is slow because nobody understands it |
| accessibility, privacy, license, ops-readiness | their subject everywhere | nothing; pass on what turns up |

This is about the whole codebase at one commit. Reviewing or tidying up a current change is another task.

## Where to look

- Code: `src/`, `prisma/*.ts`, `tools/`, `e2e/`. Test code counts too, with a milder scale: repetition that keeps a test readable is fine.
- The most expensive mistakes are possible in code about logins and links (`src/lib/credentials.ts`, `src/lib/members.ts`), access (`src/lib/action-teams.ts`, `src/lib/chapter-db.ts`), deleting (`src/lib/delete-account.ts`, the clean-up jobs) and emails to many people. Weigh findings there one step higher than the same thing on a page for admins.
- Long but flat, so not a finding because of their length: message files, legal pages (`*-de.tsx`, `*-en.tsx`), word lists, golden masters, applied migrations.
- Already enforced by `eslint.config.mjs` and tests, so not to be checked by hand: no untyped values, no unused variables, no German outside of the UI, no text written into pages, equal keys in both message files, a declared access level for every route.

## Inventory

Run from the root of the repository. The commands only read and need nothing that isn't installed.

```bash
# Longest files
find src prisma tools e2e \( -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' \) | xargs -d '\n' wc -l | sort -rn | head -40

# Complex, long, deeply nested functions and nested ternaries. Takes about a minute.
# The limits are for sorting, not a standard of this project
npx eslint src --ignore-pattern 'src/__tests__/**' --rule '{"complexity":["warn",15],"max-depth":["warn",4],"max-params":["warn",4],"max-lines-per-function":["warn",{"max":120,"skipBlankLines":true,"skipComments":true}],"no-nested-ternary":"warn"}'

# State per component
grep -rc 'useState' src/app src/components --include='*.tsx' | grep -v ':0' | sort -t: -k2 -rn | head -15

# Changed most often: long and often changed is worse than long
git log --since='6 months ago' --format= --name-only -- src | sort | uniq -c | sort -rn | head -30

# Exports that nobody else mentions, or only tests. A hint: the name may be used in its own file
node -e '
const fs = require("fs"), path = require("path");
const read = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => /\.(ts|tsx|mjs)$/.test(f)).map((f) => [f, fs.readFileSync(f, "utf8")]);
const all = ["src", "prisma", "e2e", "tools"].flatMap(read);
for (const [file, text] of all.filter(([f]) => /^src\/(lib|components|i18n)\//.test(f)))
  for (const [, name] of text.matchAll(/^export (?:default )?(?:async )?(?:function|const|class|interface|type) (\w+)/gm)) {
    const users = all.filter(([f, t]) => f !== file && new RegExp(`\\b${name}\\b`).test(t)).map(([f]) => f);
    if (users.every((f) => f.includes("__tests__"))) console.log(users.length ? "only tests" : "nobody    ", file, name);
  }'

# Types bypassed, checks switched off, open ends
grep -rnE 'as unknown as|as never|\bas any\b|eslint-disable|@ts-(ignore|expect-error|nocheck)|TODO|FIXME|HACK' src prisma e2e tools --include='*.ts' --include='*.tsx' --include='*.mjs'

# Failures that are caught without looking at them
grep -rnE 'catch \{|\.catch\(\(\) =>' src --include='*.ts' --include='*.tsx' | grep -v __tests__

# Calculated numbers
grep -rnE '\b[0-9_]+ \* [0-9_]+' src --include='*.ts' --include='*.tsx' | grep -v __tests__
```

There is no tool for duplicated code, and none is needed for the assessment: compare siblings (new and edit pages, page and export, the German and English part of a pair, the kinds of links) side by side with `diff`.

A hit is where to read, not what to report. Report the worst examples with their consequence, not the list.

## Standards as a lens

- Fowler, "Refactoring": the names of common smells, useful as shared vocabulary
- Martin, "Clean Code": names, functions, comments, errors
- "Don't repeat yourself", read as "one place per decision", not "no similar lines"

Limits for lines or branches are no standard here. A rule against this project's own habits needs a reason of its own.

## Severity in this domain

| Level | Example |
|---|---|
| CRITICAL | A rule about logins, access or deletion exists in several copies that already differ, or will with the next ordinary change |
| HIGH | A function central to emails, access or accounts that nobody can change with confidence; a swallowed error that hides lost signups or unsent emails |
| MEDIUM | A page or function with several jobs that is changed often; the same knowledge in several places outside of the critical parts; a comment that says the opposite of the code |
| LOW | An unclear name, a leftover, an unnamed number whose meaning can be guessed |
| INFO | A habit that works and should be kept |

## Checklists

1. [Duplicated knowledge](checklists/01-duplicated-knowledge.md)
2. [Names](checklists/02-names.md)
3. [Functions and control flow](checklists/03-functions-and-control-flow.md)
4. [Overloaded files and data that travels together](checklists/04-overloaded-files.md)
5. [Leftovers and code for the past](checklists/05-leftovers.md)
6. [Numbers and fixed values](checklists/06-numbers-and-fixed-values.md)
7. [Comments](checklists/07-comments.md)
8. [Errors and async code](checklists/08-errors-and-async-code.md)
9. [Types and habits](checklists/09-types-and-habits.md)

## The report

`docs/assessments/code-quality/clean-code-assessment-YYYY-MM-DD.md`, structured as in the method. In addition:

- A fix here changes how the code reads, not what it does. If copies differ and the fix makes them equal, say which behavior wins and for whom that changes something.
- Name the test that holds the behavior in place. If there is none, writing it is the first step of the fix.
- The appendix has the inventory as numbers, so that the next assessment can compare them.
