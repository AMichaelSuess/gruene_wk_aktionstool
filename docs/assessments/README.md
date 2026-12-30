# Assessments

Regular checks of the app, one per domain. Each has a skill in `.claude/skills/` with the questions to ask, and writes a dated report into a folder here. Start one in Claude Code with its name, for example `/security-assessment`. The questions also work as a checklist for people.

- [How assessments are done](method.md): evidence, severities, findings, reports. Applies to all of them
- [What the questions are for](intentions.md): the intention behind every set of questions

| Domain | Question it answers | Skill | Latest report |
|---|---|---|---|
| Security | Can someone see, change or break what they shouldn't? | `security-assessment` | [2026-11-21](security/security-assessment-2026-11-21.md) |
| Privacy | Is every use of personal data allowed, needed, explained and ended in time? | `privacy-assessment` | – |
| Accessibility and languages | Can everyone sign up and work with the app, in German and English? | `accessibility-assessment` | – |
| Operations | Would we notice a failure, and could we recover from it? | `ops-readiness-assessment` | – |
| Tests | Would the tests catch a mistake before volunteers do? | `qa-assessment` | – |
| API | Do the endpoints behave predictably, also when something goes wrong? | `api-assessment` | – |
| Architecture | Does the structure make the next change easier? | `architecture-assessment` | – |
| Code quality | Can someone new read and change the code safely? | `clean-code-assessment` | – |
| Performance | Is the app fast on an old phone, and does it hold on a busy day? | `performance-assessment` | – |
| Licenses | May we use and pass on everything we ship? | `license-assessment` | – |
| Overall | What do all of these say together, and what comes next? | `overall-assessment` (last, reads only the reports) | – |

The security reports of November 2026 were written before this method existed, so their structure differs.

When to run one:

- **Security and privacy**: before a new chapter joins, and after changes to the login, the roles, the separation of chapters or the stored personal data
- **Accessibility and performance**: after larger changes to the public pages
- **Operations**: before the start of a campaign, and after changes to the hosting
- **Licenses**: after new dependencies, fonts or images
- **The others**: once or twice a year, or before a large refactoring

After a run, add the report to the table.
