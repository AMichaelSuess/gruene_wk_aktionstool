---
name: privacy-assessment
description: Assess whether the app handles the personal data of volunteers, contacts, experts and admins lawfully and as its privacy policy promises (GDPR, BDSG, TDDDG). Use before a release that touches personal data, before another chapter joins, when a provider or the operator changes, or for a regular review.
---

# Privacy assessment

**The question:** may the chapters process this data the way the app does it, do people know about it, and could the chapter prove it if someone asked?

Signing up for an action of a party says something about a person's political opinions. Such data has special protection (Art. 9 GDPR), and a leak or a careless copy can cost somebody their job or their peace at home. That is the harm this assessment looks for. Missing paperwork matters too, but mostly because nobody can answer a volunteer, an authority or a journalist without it.

Read `docs/assessments/method.md` first. It applies in full.

This is a technical and organizational review, not legal advice. Where the answer depends on how a law is read, describe the facts and the open question, and name the data protection officer (DPO) of the chapter as the one to decide.

## Borders

| Topic | Belongs to |
|---|---|
| Can someone get at data they shouldn't: roles, chapters, tokens, encryption, headers | `security-assessment`. Here: *should* that role see it at all, and what follows if the protection fails |
| Shape of API responses in general | `api-assessment`. Here: personal data in them without a purpose |
| Are the privacy policy and consent texts easy to read and use | `accessibility-assessment`. Here: are they true and complete |
| Do backups, alerts and scheduled tasks work | `ops-readiness-assessment`. Here: what they mean for deletion deadlines and incidents |
| Attribution duties for map data | `license-assessment` |

If a finding belongs to a neighbor, write one sentence and point there.

## Where to look

- **What is stored:** `prisma/schema.prisma`
- **What is promised:** `src/app/[locale]/(public)/privacy/` and `/imprint/` (the German text is the binding one), the consent texts in `src/lib/consent.ts`, the checkbox in `src/components/SignupForm.tsx`, the emails in `src/lib/email-templates.ts`
- **What is deleted:** `src/app/api/cron/cleanup-signups/route.ts`, `src/app/api/cron/cleanup-accounts/route.ts`, `src/lib/account-cleanup.ts`, `src/lib/delete-account.ts`, `src/lib/delete-chapter.ts`
- **What leaves the app:** `src/lib/excel.ts`, `src/lib/email.ts`, `src/lib/geocoding.ts`, `src/lib/calendar.ts`, `src/lib/map-config.ts`, `src/lib/audit.ts`
- **Who is who:** "Operator" and "Emails and cron jobs" in `docs/planning/multi-tenancy.md`, `operatorOf()` and `platformConfig()` in `src/lib/platform-config.ts`, "Processors" and "Operator" in `docs/configuration.md`
- **What has been decided:** `docs/implementation/login.md`, "Constraints" in `CLAUDE.md`, and the points for the DPO in "Release with volunteer accounts" in `docs/deployment/coolify-deployment.md`

## Inventory

Build the data map first (checklist 01). Every later question refers to it, and it becomes the appendix of the report. These read-only commands help; they are not a complete search.

```bash
# Tables and columns
grep -nE "^model |^  [a-zA-Z]+ +(String|DateTime|Language)" prisma/schema.prisma
# Everything the browser stores
grep -rnE "localStorage|sessionStorage|document\.cookie|cookies\(\)|cookies\.set" src --include=*.ts --include=*.tsx | grep -v __tests__
# Requests to other servers, and links to them
grep -rnE "https://" src --include=*.ts --include=*.tsx | grep -v __tests__
# Everything that deletes or anonymizes
grep -rnE "deleteMany|\.delete\(|updateMany" src/lib src/app/api prisma/*.ts
# What is written to the server log
grep -rnE "audit\(|logServerError\(|console\." src prisma/*.ts --include=*.ts --include=*.tsx | grep -v __tests__
```

Counts for the head of the report: tables with personal data, places where data is collected, recipients outside the app, kinds of files and emails with data of volunteers.

## Standards as a lens

- **GDPR:** Art. 5 (principles), 6, 7 and 9 (basis, consent, special categories), 8 (minors), 12–22 (information and rights), 25 (by design and by default), 26 and 28 (joint controllers, processors), 30 (records), 32–34 (security, incidents), 35 and 36 (impact assessment), 37 (DPO), 44–49 (other countries)
- **BDSG:** § 38 (when a DPO is required in Germany)
- **TDDDG:** § 25 (storing and reading on the device of the visitor). Called TTDSG until May 2024
- **DDG** § 5 and **MStV** § 18 (imprint). The DDG replaced the TMG in May 2024
- Guidelines of the European Data Protection Board and the German data protection conference (DSK)

These laws are being reworked in Berlin and Brussels. Check the current wording before a finding relies on it, and give the date of the check.

## Severity

| Level | Examples in this domain |
|---|---|
| CRITICAL | Names or contact details of volunteers are public or go to someone outside of the party. Sensitive data is processed although no basis can be named |
| HIGH | Data stays although the policy says it is deleted. The policy or a consent text says something untrue about recipients, purpose or duration. A person can't get their data deleted. A chapter goes live without an agreement with the operator |
| MEDIUM | A plausible basis that nobody has written down. More data or more viewers than the purpose needs. Copies outside of the app without any rule. No plan for an incident |
| LOW | Imprecise wording without a wrong impression, records that are out of date |
| INFO | A safeguard that works, or a question that has been answered |

Contracts, records and settings of the providers are not in the repository. Such a finding describes the data flow that the code proves, asks for the document, and is marked `[UNVERIFIED]`.

## Checklists

1. [Data map and responsibility](checklists/01-data-map-and-responsibility.md)
2. [Political opinions and legal basis](checklists/02-political-opinions-and-legal-basis.md)
3. [Rights of the people](checklists/03-rights-of-the-people.md)
4. [Only what is needed, only for those who need it](checklists/04-only-what-is-needed.md)
5. [Copies outside of the app](checklists/05-copies-outside-the-app.md)
6. [Retention and deletion](checklists/06-retention-and-deletion.md)
7. [Recipients and other countries](checklists/07-recipients-and-other-countries.md)
8. [Privacy policy and imprint](checklists/08-privacy-policy-and-imprint.md)
9. [Browser storage, map and embedding](checklists/09-browser-storage-map-and-embedding.md)
10. [Proof and incidents](checklists/10-proof-and-incidents.md)

## The report

`docs/assessments/privacy/privacy-assessment-YYYY-MM-DD.md`, with these additions to the common structure:

- After the verdict, the data map as a table: data, whose, where stored, purpose, legal basis, who sees or receives it, deleted when.
- The list of actions has three parts, because different people do them: code, documents and contracts, questions for the DPO. Phrase each question so that it can be sent as it is.
- A change to a consent text or the privacy policy is a proposal, never a finished text: a chapter has to approve it. Give both languages.
- For the rules on changing these texts (versions, both languages, date of the policy), see `CLAUDE.md` and `docs/implementation/login.md`.
