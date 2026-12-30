# How assessments are done

These rules apply to every assessment skill in `.claude/skills/`. A skill adds only what is special about its domain: the questions, the standards, the meaning of the severities and the borders to its neighbours. If a skill contradicts this page, the skill wins.

## What we measure against

The app is run by volunteers and a very small team, for chapters of a political party. Many of its users are older people who are not used to web tools, and it stores personal data that hints at political opinions. That sets the bar:

- Judge by consequence, not by conformity. A deviation from a standard is a finding only if someone could be harmed, locked out, misled or slowed down by it.
- Suggest what a small team can keep up. "Introduce a tool" is a good fix only if somebody will look at its output.
- Privacy and simplicity for volunteers outrank elegance.

## Before the first question

1. **Fix the state.** Note `git rev-parse HEAD`, the branch and whether the working tree has uncommitted changes. If it has, say which state was assessed.
2. **Take inventory from the code**, never from the skill or from `CLAUDE.md`. Each skill says what to count. The commands are the starting point, not the limit.
3. **Compare with the skill.** What exists in the code but not in the skill is assessed too, under the closest questions. What the skill names but the code no longer has is skipped. List both under "Skill drift" in the report, so that the skill can be corrected afterwards.
4. **Read the settled decisions** that touch the domain (next section).

## Settled decisions

There is no separate register of decisions. They are written down in:

- `CLAUDE.md`, above all "Constraints", "Several Chapters", "Login" and "Authorization Pattern"
- `docs/implementation/login.md` and `docs/implementation/languages.md`
- `docs/planning/multi-tenancy.md`
- `docs/deployment/coolify-deployment.md`
- the reasons given in comments next to the code

A settled decision is not a finding. Check instead whether its reason still holds and whether the code still follows it. If the reason is gone, or the condition for a second look has been met, that is a finding. Every report has a section that lists the decisions it checked and the result.

## Evidence

- Follow a suspicion through all layers before writing it down: `src/proxy.ts`, the role check, the scoped database client, the validation, the constraint in the database. Many things that look missing in one place are done in another.
- "There is no …" needs a search that would have found it. Name the search.
- Numbers come from a command that was run. Name the command. If something could not be run, say so.
- What cannot be decided from the repository (contracts, server settings, the live site) is marked `[UNVERIFIED]` in the title, with the check that would settle it and who can do it.
- Never test against production or against services of others. Local runs, the test databases and the E2E stubs are enough.
- Assessing changes nothing. Code, tests and settings stay as they are, and throwaway files stay outside of the repository.

## Severity

Each skill defines the levels for its domain. The common meaning:

| Level | Meaning |
|---|---|
| CRITICAL | Harm is happening or can be caused by anyone. Stop and fix. |
| HIGH | A realistic path to harm, or a safeguard the app relies on is missing. Fix next. |
| MEDIUM | A weakness that needs something else to go wrong first, or a steady cost. Plan it. |
| LOW | Small improvement without a direct path to harm. |
| INFO | Observation or strength. Nothing to do. |

If in doubt between two levels, describe the scenario in one sentence. If you can't, it is the lower one.

## Findings

The reader is a developer who was not there, or a coding agent without the context. A finding must be enough to fix the problem without repeating the analysis. Number them through the whole report: `### F-3 [MEDIUM] Title that states the problem`.

| Field | Content | For LOW and INFO |
|---|---|---|
| Location | Every affected place as `path:line`, not only the first | required |
| Today | What happens now, with the lines that show it | required |
| Measured against | The rule, standard or decision it deviates from | required |
| Consequence | Who is affected, and how | required |
| Fix | The change itself, complete for one place, the others listed | short |
| Why it works | What must not be simplified away | – |
| Watch out | Rules of the project that apply, and neighbouring behaviour that is intended | – |
| Proof | The test that fails before and passes after, or the check by hand | – |

Rules of the project that apply to most fixes:

- Texts of the UI go into both message files; the legal pages and consent texts have their own rules (`CLAUDE.md`).
- A change to the schema needs a new migration. Applied ones are pinned by checksum.
- Every fix comes with a test, and `npm run check` passes. Golden masters are updated only for intended changes.
- UI changes work in both themes, at 320 px, and for people who rarely use a computer.
- New routes go into the lists of the route access test and the isolation test.

## The report

Written to `docs/assessments/<domain>/<name>-assessment-YYYY-MM-DD.md`, in English, German terms of the UI in double quotes. A report is a snapshot: it is never rewritten for a later state, only marked (see below). Write it section by section, so that an interrupted run leaves something useful.

1. Title with the date, then commit, branch and the counts of the inventory
2. Skill drift, if any
3. Verdict: one line, then two or three sentences of reasons
4. Table with one row per set of questions: ✅ good, ⚠️ needs work, ❌ critical, or "n/a", and the number of findings per severity
5. Findings by set of questions. A set without findings gets one line that says what was checked
6. Settled decisions that were checked
7. Actions in order: now, next, later; with a rough size (S up to half a day, M one or two days, L more) and the numbers of the findings
8. Strengths that a fix must not undo
9. Appendix with the inventory
10. Changes since the last assessment

Report findings, not the process. No padding and no summary of the summary.

Reports are in a repository that others can read. No names or data of volunteers, no secrets, no addresses of servers. Before committing a report with an open CRITICAL or HIGH finding that can be exploited, ask the maintainer whether to fix it first.

## Fresh eyes, then compare

Do not open earlier reports of the same domain before the new one is complete: they steer the eye to what was found last time. Then read the latest one and add section 10: what is fixed, what is still open, and what was fixed once and is back. For something that came back, suggest the test that would have caught it. The comparison doesn't change the new findings.

## After the report

When a finding is dealt with, add a line below its title. The rest of the report stays as it was:

- `**Fixed** (YYYY-MM-DD, commit)`
- `**Accepted** (YYYY-MM-DD): reason, and when to look again`
- `**Partly fixed** (YYYY-MM-DD): what is left`

An accepted finding that is a lasting decision also goes to the place where the next developer will look for it (see "Settled decisions"). The overall assessment relies on these lines.
