---
name: architecture-assessment
description: Assess the structure of the app - layers, dependencies, outside services, the domain model, the separation of chapters, page structure, configuration, the scripts around the app, and whether docs and guard tests still match the code. Use for an architecture review, before a larger rebuild or a new kind of feature, or when a small change keeps touching many unrelated files. Writes a dated report to docs/assessments/architecture/.
---

# Architecture assessment

The question: can one or two people who know the app only from its code and docs change one part of it without breaking another that they didn't think of?

It looks at the parts and how they depend on each other, not at the lines inside them. The best structure here is the one a small team can hold in its head, so a missing layer is as fine as an extra one is suspicious until somebody can name the change that gets harder.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first, it applies in full.

## Borders

| Neighbor | It owns | This one owns |
|---|---|---|
| clean-code | names, functions, duplicated lines, dead code | naming schemes, duplicated concepts, where a responsibility lives |
| security | whether a check stops an attacker or another chapter | whether there is one place for the check and whether code can bypass it by accident |
| api | the contract of the routes: status codes, fields, validation | what is behind them: what a handler does itself and what it hands on |
| performance | speed and load | structure that rules out a second process or a cache at all |
| ops-readiness | deployment, backups, monitoring, running the jobs | the assumptions about the environment that are built into the code |
| qa | whether the tests are good and are run | whether a rule of the architecture has a guard, and what that guard covers |
| privacy, accessibility, license | their subject everywhere | nothing; pass on what turns up |

`docs/planning/rewrite.md` describes another app that may be built one day. This assessment is about the one that exists. Differences between the two are not findings.

## Where to look

Facts to check, not to trust:

- One Next.js app (App Router): pages in `src/app/[locale]/`, route handlers in `src/app/api/`, shared code in `src/lib/`, UI parts in `src/components/`, languages in `src/i18n/` and `messages/`. `src/proxy.ts` sees nearly every request first.
- Most pages run in the browser and fetch from the routes. `src/lib/api.ts` derives the types of the responses from the handlers.
- Two database clients: `src/lib/chapter-db.ts` sees one chapter, `src/lib/db.ts` sees everything. `eslint.config.mjs` lists who may use the second one.
- Settings of a chapter are in the database, those of the server in the environment. Both are read at runtime; `src/instrumentation-node.ts` checks them at the start.
- More programs share the code: `prisma/*.ts` (setup, emergencies, checks), `tools/`, `e2e/`, and the cron routes, which are called from outside.
- The intended structure is described in `CLAUDE.md`, `docs/planning/multi-tenancy.md`, `docs/configuration.md`, `docs/implementation/` and `docs/design/theming.md`.

## Inventory

Run from the root of the repository. The commands only read.

```bash
# Size of the parts
for d in 'src/app/[locale]' src/app/api src/lib src/components src/i18n prisma tools e2e; do
  printf '%-20s %s\n' "$d" "$(find "$d" \( -name '*.ts' -o -name '*.tsx' -o -name '*.mjs' \) | wc -l)"; done

# What most of the code depends on
grep -rhoE 'from "(@/lib|\.)/[a-z-]+"' src/lib src/app src/components | sed -E 's/.*\/|"//g' | sort | uniq -c | sort -rn | head -25

# Shared code that knows a page or a route (without type imports)
grep -rnE 'from "@/(app|components)' src/lib src/i18n | grep -v 'import type'

# Which handlers work without the limit to one chapter
grep -rlE 'from "@/lib/db"' src/app

# Where the environment is read
grep -rnE 'process\.env|env\.[A-Z_]{4,}' src prisma tools *.ts --include='*.ts' --include='*.mjs' | grep -v __tests__

# State that lives in the process
grep -rnE 'globalThis|new Map\(|createRateLimiter\(|createFailureCounter\(|createRunGuard\(' src --include='*.ts' | grep -v __tests__

# Import cycles, without type imports
node -e '
const fs = require("fs"), path = require("path");
const files = fs.readdirSync("src", { recursive: true }).map((f) => path.join("src", f)).filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
const find = (base) => [base, base + ".ts", base + ".tsx"].find((f) => files.includes(f));
const imports = /^(?:import|export)(?! type)[^;]*? from "((?:@\/|\.)[^"]+)"/gm;
const graph = Object.fromEntries(files.map((f) => [f, [...fs.readFileSync(f, "utf8").matchAll(imports)]
  .map(([, to]) => find(to.startsWith("@/") ? "src/" + to.slice(2) : path.join(path.dirname(f), to))).filter(Boolean)]));
const done = new Set();
const walk = (f, trail) => {
  if (trail.includes(f)) return console.log("cycle:", [...trail.slice(trail.indexOf(f)), f].join(" -> "));
  if (done.has(f)) return;
  graph[f].forEach((to) => walk(to, [...trail, f]));
  done.add(f);
};
files.forEach((f) => walk(f, []));
console.log(files.length, "files,", Object.values(graph).flat().length, "imports");'
```

An import is a hint, not a finding. Read how the imported thing is used before calling it coupling.

## Standards as a lens

- The dependency rule: business rules don't depend on how they are delivered or stored
- Domain-driven design: one word for one concept, and a place that guards its invariants
- The Twelve-Factor App: configuration, backing services, processes, parity between environments
- Coupling and cohesion: things that change together are together

None of them is a goal. Ports, repositories, service classes or a dependency injection framework are a recommendation only if they remove a cost that the report can show.

## Severity in this domain

| Level | Example |
|---|---|
| CRITICAL | An ordinary change is likely to mix data of two chapters or to send emails to the wrong people, and neither a type, a test nor a constraint would notice |
| HIGH | A central rule (who may see an action, when signups are deleted, when an account ends) is decided in several places that can drift apart; a guard the team relies on no longer covers what it promises |
| MEDIUM | A concept without a clear home; an outside service that can't be replaced without touching many callers; a document that would lead the next developer to a wrong change |
| LOW | A misplaced file, a naming scheme with exceptions, an indirection without a purpose |
| INFO | A sound structure worth keeping, or an assumption that is fine today and should be written down |

## Checklists

1. [Layers and responsibilities](checklists/01-layers-and-responsibilities.md)
2. [Dependencies](checklists/02-dependencies.md)
3. [Services outside of the app](checklists/03-services-outside-of-the-app.md)
4. [Domain model and vocabulary](checklists/04-domain-model-and-vocabulary.md)
5. [Chapters as a boundary](checklists/05-chapters-as-a-boundary.md)
6. [Recurring patterns](checklists/06-recurring-patterns.md)
7. [Pages, languages and themes](checklists/07-pages-languages-and-themes.md)
8. [Configuration and start](checklists/08-configuration-and-start.md)
9. [Other programs, one codebase](checklists/09-other-programs-one-codebase.md)
10. [Docs, decisions and guards](checklists/10-docs-decisions-and-guards.md)

## The report

`docs/assessments/architecture/architecture-assessment-YYYY-MM-DD.md`, structured as in the method. In addition:

- The appendix holds the inventory and a short map of the parts with the direction of their dependencies.
- The fix of a structural finding is a sequence of small steps, each of which leaves `npm run check` green and changes no behavior. A step that does change behavior is a separate finding.
- Where a boundary should hold from now on, name the guard: a lint rule, a type, a test that lists what it covers. A sentence in a document alone is the weakest answer.
