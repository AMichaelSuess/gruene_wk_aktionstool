---
name: overall-assessment
description: Combine the latest reports of all assessment domains into one picture of where the app stands and what matters next. Use after the single assessments have been run, for a release decision, a handover, or before another chapter joins. Reads reports, not code.
---

# Overall assessment

**The question:** taken together, is this app good enough to be trusted with the volunteers of several chapters, and what is the next thing worth doing?

The single reports can't answer it. Each sees one domain, and each describes the day it was written: a report whose findings have all been fixed still opens with its old verdict. This assessment reads the latest report of every domain, works out what is true now, and weighs the domains against each other.

`docs/assessments/method.md` applies to the tone and the "Fresh eyes" rule. Its rules about evidence and findings don't: nothing is measured here.

## What it doesn't do

- It has no findings of its own. Every statement points to a finding in a report (`security F-3`). A gap that no report covers is listed as "not assessed", with the skill that would cover it.
- It doesn't audit code. The only look at the repository is the check whether a finding was fixed (step 2).
- It doesn't start the other assessments. If reports are missing or old, say which ones to run, and let the maintainer decide.

## Step 1: Collect the reports

Take the newest dated file per domain:

| Domain | Folder in `docs/assessments/` | Skill |
|---|---|---|
| Security | `security/` | `security-assessment` |
| Privacy | `privacy/` | `privacy-assessment` |
| Accessibility and languages | `accessibility/` | `accessibility-assessment` |
| Operations | `operations/` | `ops-readiness-assessment` |
| Tests | `qa/` | `qa-assessment` |
| API | `api/` | `api-assessment` |
| Architecture | `architecture/` | `architecture-assessment` |
| Code quality | `code-quality/` | `clean-code-assessment` |
| Performance | `performance/` | `performance-assessment` |
| Licenses | `dependencies/` | `license-assessment` |

For each one, look at what has changed since: `git log --oneline <commit of the report>..HEAD -- <folders the domain is about>`. Then give it one of these labels:

- **current**: nothing relevant has changed, apart from fixes of its findings
- **aging**: relevant code has changed in a way the report couldn't know (a new area, another login, a new table with personal data). Its verdict counts with a caveat
- **missing**: no report. The domain has no rating, and nobody guesses one

## Step 2: From the verdict then to the state now

Go through every finding of every report and sort it:

- **fixed**: marked as fixed, and the commit exists. For CRITICAL and HIGH, also look whether the fix and its test are still in the code
- **accepted**: a decision with a reason. Closed, but counted separately, because reasons can expire
- **partly fixed**: say what is left
- **open**: everything else, also findings without any mark. If the code suggests that an unmarked finding has been fixed, write "probably fixed, not marked", and count it as open

Then judge the domain by what is still open, not by the verdict in the report. Where both differ, show both.

## Step 3: Rate each domain

One rating per domain, with one sentence that names the reason. The yardstick is a well-kept app of a small volunteer team that stores sensitive personal data, not the platform of a large company.

- **Strong**: better than such a team usually manages, nothing important open
- **Solid**: does its job, what is open is small or accepted
- **Mixed**: good in one half, weak in the other. Name both halves
- **Weak**: something important is open. Name it
- **Not assessed**: no report

No points and no averages. A strong test suite doesn't make up for a missing backup.

## Step 4: Look across the domains

This is the part that no single report can deliver:

- Which findings of different domains have the same cause? One fix may close several.
- Which findings make each other worse, for example a gap in the monitoring and a job whose failure nobody would notice?
- Do two reports contradict each other, or does the fix one asks for hurt another domain?
- Which areas does no report cover? Compare the areas of the app with the inventories in the reports.
- What is work on the code, and what is work around it (contracts, notices, backups, responsibilities, a second person who can help)? The second kind is easily overlooked, because no test fails.

To check for blind spots, place the domains on the characteristics of ISO/IEC 25010:

| Characteristic | Mainly from |
|---|---|
| Functional suitability | API, tests |
| Performance efficiency | performance |
| Compatibility | API (calendar, embeds, Excel), only touched |
| Usability | accessibility and languages |
| Reliability | operations |
| Security | security |
| Maintainability | architecture, code quality, tests |
| Portability | architecture (settings, container), only touched |

Privacy and licenses are legal duties and have no place in that model. They get their own rows.

## Step 5: Say what it means

Answer these directly, each with the findings that decide it:

1. Can the app run as it is for the chapters that are live?
2. Can another chapter join, with its own responsibility for the data?
3. Could someone other than the maintainer keep it running next month?
4. Which three to five things come next, in which order, and why these?

## The report

`docs/assessments/overall/overall-assessment-YYYY-MM-DD.md`, a snapshot like the others:

1. Title, commit, branch, and the reports used with date and label
2. Verdict in one paragraph, readable for someone who doesn't write code. Domains that are aging or missing are named here, not only further down
3. Table of the domains: then, now, rating, findings open / accepted / fixed
4. Table of the characteristics from step 4
5. What connects the domains
6. The answers from step 5
7. Per domain: what has changed since its report, with the numbers of the findings
8. Changes since the last overall assessment: which ratings moved, and why

End with one sentence saying that this is a summary of other reports, not an audit. Then add the report to the table in `docs/assessments/README.md`.
