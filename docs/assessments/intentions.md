# What the assessment questions are for

Each assessment skill in `.claude/skills/` asks many questions. This page says what they are meant to prevent, so that someone can add, change or drop a question without losing its purpose. A question that no longer serves its intention should go.

The tables start from sets of questions that are common in audits of web apps. The last column shows where this project asks them, or why it doesn't. "New here" lists what this app needs in addition.

## Security

Can somebody read, change or take over what isn't theirs? The set looks beyond missing login checks: the worst flaws are requests by people who are logged in properly but touch data of somebody else, and endpoints that should not exist.

| Question set | Intention | Here |
|---|---|---|
| Authorization and business logic | Being logged in with the right role must not be mistaken for being allowed to touch this row, and no forgotten endpoint may create accounts or raise rights | [01 Who may do what](../../.claude/skills/security-assessment/checklists/01-access-rights.md); the part on tenants became a set of its own, [02 Separation of chapters](../../.claude/skills/security-assessment/checklists/02-chapter-separation.md) |
| Secrets and credentials | A copy of the code or its history must not open anything | [11 Secrets, logs and stored data](../../.claude/skills/security-assessment/checklists/11-secrets-and-logs.md) |
| Authentication | A guess, a stolen token or an old session must not become a login, and nobody learns who has an account | [03 Login, sessions and trusted browsers](../../.claude/skills/security-assessment/checklists/03-login-and-sessions.md); tokens in links moved to [04 Links in emails](../../.claude/skills/security-assessment/checklists/04-email-links.md) |
| Database | Input must not change a query, and a new column must not leak by itself | [06 Requests, validation and database](../../.claude/skills/security-assessment/checklists/06-requests-and-database.md) |
| File storage | Files of others must not be reachable by guessing a path, and uploads must do no harm | The app stores no files. What is left, import and export, is in [08 Excel and other files](../../.claude/skills/security-assessment/checklists/08-files-in-and-out.md) |
| Input validation | Only the expected shape gets in, and nobody sets fields the form doesn't offer | [06 Requests, validation and database](../../.claude/skills/security-assessment/checklists/06-requests-and-database.md) |
| API protection | Limits, errors, headers and origin checks must hold against scripts and foreign websites | Split: abuse in [05 Public forms and pages](../../.claude/skills/security-assessment/checklists/05-public-surface.md), origin, redirects and errors in [06 Requests, validation and database](../../.claude/skills/security-assessment/checklists/06-requests-and-database.md), headers in [07 Browser: scripts, CSP and embeds](../../.claude/skills/security-assessment/checklists/07-browser-and-embeds.md) |
| External services | An outside service must not learn too much, be paid for by strangers or stop the app | [10 Other servers](../../.claude/skills/security-assessment/checklists/10-outbound-services.md) |
| Sensitive data | The most delicate data gets the strongest protection and is kept no longer than needed | [11 Secrets, logs and stored data](../../.claude/skills/security-assessment/checklists/11-secrets-and-logs.md); here the delicate fact is who takes part. Retention is part of the privacy assessment |
| Email | Text from forms must not turn into markup, headers or recipients | [09 Email content and chapter settings](../../.claude/skills/security-assessment/checklists/09-emails-and-settings.md) |
| Logging | Logs must not become a second, unprotected copy of the data, and nobody may forge them | [11 Secrets, logs and stored data](../../.claude/skills/security-assessment/checklists/11-secrets-and-logs.md); added whether the log is enough to clear up a leak |
| Scheduled jobs | Work without a user must not run twice, fail silently or be started by strangers | [12 Cron endpoints and server scripts](../../.claude/skills/security-assessment/checklists/12-cron-and-scripts.md); here the jobs are HTTP endpoints |
| Frontend | No foreign script in the browser, no secrets in the bundle | [07 Browser: scripts, CSP and embeds](../../.claude/skills/security-assessment/checklists/07-browser-and-embeds.md) |
| Workflow states | Nobody may skip or repeat a step that sets off emails or costs | Left out as a set: an action has few states and no workflow. Cancelling is in [01](../../.claude/skills/security-assessment/checklists/01-access-rights.md), repeated emails in [05](../../.claude/skills/security-assessment/checklists/05-public-surface.md) and [12](../../.claude/skills/security-assessment/checklists/12-cron-and-scripts.md) |
| Dependencies | Known holes and foreign code must not get in unnoticed | [13 Dependencies, build and container](../../.claude/skills/security-assessment/checklists/13-supply-chain-and-container.md) |
| Tests | Tests must not contain secrets or hide a flaw | [14 Tests that guard access](../../.claude/skills/security-assessment/checklists/14-security-tests.md), extended: some rules here are kept only by a test |
| Deployment and container | The surroundings must not undo what the code protects | [13 Dependencies, build and container](../../.claude/skills/security-assessment/checklists/13-supply-chain-and-container.md) |
| Generated documents | Foreign text must not be executed while a document is made, and the result must only reach the right people | Left out as a set: no documents are rendered in a browser. The idea lives on for Excel and calendar files in [08](../../.claude/skills/security-assessment/checklists/08-files-in-and-out.md) |

New here:

- [02 Separation of chapters](../../.claude/skills/security-assessment/checklists/02-chapter-separation.md): each of the three safeguards between chapters has to work alone, and shared accounts must not become a bridge.
- [04 Links in emails](../../.claude/skills/security-assessment/checklists/04-email-links.md): there are several kinds of links, for people with and without an account. None may do the job of another, and forwarding or scanning an email must do no harm.
- [05 Public forms and pages](../../.claude/skills/security-assessment/checklists/05-public-surface.md): volunteers sign up without an account and without confirming their address. So what strangers can find out, trigger and exhaust gets a set of its own.
- Embedded forms in [07](../../.claude/skills/security-assessment/checklists/07-browser-and-embeds.md): other websites may show the form, but get nothing else.
- Settings of the chapters in [09](../../.claude/skills/security-assessment/checklists/09-emails-and-settings.md): values typed by a person end up in links, emails and security headers.
- Server scripts in [12](../../.claude/skills/security-assessment/checklists/12-cron-and-scripts.md): emergency access must not become a quiet way around the login.

## Privacy

May personal data be processed the way the software does it, are the people told the truth about it, and can the organization responsible prove both? It looks at the legal side, while the technical protection is a matter of the security assessment.

| Question set | Intention | Here |
|---|---|---|
| Inventory of personal data | Nobody can judge, protect or delete data they don't know about. A complete map comes before every judgment | [01 Data map and responsibility](../../.claude/skills/privacy-assessment/checklists/01-data-map-and-responsibility.md), with more weight on who answers for what: chapters, operator, shared accounts |
| Legal basis and consent | No processing without a reason that holds, and no consent that is unclear, bundled or impossible to prove later | [02 Political opinions and legal basis](../../.claude/skills/privacy-assessment/checklists/02-political-opinions-and-legal-basis.md), built around Art. 9 GDPR, because taking part shows a political opinion |
| Rights of the people concerned | A request for access, correction or deletion must not depend on luck. There has to be a way and somebody who knows it | [03 Rights of the people](../../.claude/skills/privacy-assessment/checklists/03-rights-of-the-people.md), above all for volunteers without an account |
| Data minimization and purpose | What isn't collected or passed on can't do harm, and data must not drift into new uses | [04 Only what is needed](../../.claude/skills/privacy-assessment/checklists/04-only-what-is-needed.md) for fields and viewers, [05 Copies outside of the app](../../.claude/skills/privacy-assessment/checklists/05-copies-outside-the-app.md) for what is passed on |
| Retention and deletion | Data must have an end that really happens, not only a promise | [06 Retention and deletion](../../.claude/skills/privacy-assessment/checklists/06-retention-and-deletion.md), turned around: deadlines exist, so it asks whether they are kept in every case |
| Processors and transfers | Every outside company that gets data is known, bound by a contract and in a country with enough protection | [07 Recipients and other countries](../../.claude/skills/privacy-assessment/checklists/07-recipients-and-other-countries.md), with the operator as processor of the chapters |
| Duty to inform | People learn at the right moment who does what with their data, completely and truthfully | [08 Privacy policy and imprint](../../.claude/skills/privacy-assessment/checklists/08-privacy-policy-and-imprint.md), centered on whether the existing text is true for each chapter and in both languages |
| Records and impact assessment | The organization has thought about its processing and its risks, and can show it | merged into [10 Proof and incidents](../../.claude/skills/privacy-assessment/checklists/10-proof-and-incidents.md) |
| Incidents and accountability | A leak is noticed, its extent can be determined, and it is reported in time by someone who knows that it is their job | [10 Proof and incidents](../../.claude/skills/privacy-assessment/checklists/10-proof-and-incidents.md) |
| Cookies and tracking | Nothing is stored on a device without need or consent, and a consent banner does what it claims | [09 Browser storage, map and embedding](../../.claude/skills/privacy-assessment/checklists/09-browser-storage-map-and-embedding.md). Questions about banners, analytics and advertising were left out: the app has none, and the set checks that it stays that way |

New here:

- [05 Copies outside of the app](../../.claude/skills/privacy-assessment/checklists/05-copies-outside-the-app.md): exported lists, Signal texts and daily summaries live on after the app has deleted the data. Only rules and habits protect them there.
- Within other sets: shared accounts across chapters, contact persons who never entered their data themselves, statistics that should be anonymous even for tiny actions, the form embedded in other websites, and deletion that depends on a scheduler outside of the app.

## Accessibility and languages

Can people who don't see, hear, move or read like the developer still finish the tasks the app exists for, in their own language? And does anything stop barriers from coming back?

| Question set | Intention | Here |
|---|---|---|
| Perceivable content | Nobody misses information because it exists only as an image, a faint text or a color | [02 Seeing](../../.claude/skills/accessibility-assessment/checklists/02-seeing.md), calculated for both themes |
| Operation without a mouse | Nobody is shut out, trapped or lost when using the keyboard, and small targets don't defeat unsteady hands | [03 Keyboard and pointer](../../.claude/skills/accessibility-assessment/checklists/03-keyboard-and-pointer.md) |
| Understandable pages | People know what is expected, what went wrong and what happens next, and nothing surprises them | Split: words into [08 Plain language](../../.claude/skills/accessibility-assessment/checklists/08-plain-language.md), errors into [05 Forms that forgive](../../.claude/skills/accessibility-assessment/checklists/05-forms.md), language of the page into [09 Two languages](../../.claude/skills/accessibility-assessment/checklists/09-two-languages.md) |
| Semantics and ARIA | Assistive technology gets the outline of a page and the name, role and state of each control, and hand-built widgets don't lie about themselves | [04 Structure and names](../../.claude/skills/accessibility-assessment/checklists/04-structure-and-names.md) |
| Forms and validation | The most valuable task isn't lost to a field nobody can identify or an error nobody hears about | [05 Forms that forgive](../../.claude/skills/accessibility-assessment/checklists/05-forms.md) |
| Dynamic content | Changes without a page load don't pass unnoticed and don't take the focus away | [06 Pages that change](../../.claude/skills/accessibility-assessment/checklists/06-changing-pages.md), with links and sessions that expire |
| Zoom, reflow and mobile | Enlarged text and small screens don't cut off content or functions | [07 Small screens and large text](../../.claude/skills/accessibility-assessment/checklists/07-small-screens.md) |
| Completeness of languages | Every language is a full version, with correct grammar and formats, instead of a partial one with gaps | [09 Two languages](../../.claude/skills/accessibility-assessment/checklists/09-two-languages.md), for two languages; questions about many languages, currencies and writing direction left out, the app has none of them |
| Tooling and enforcement | What was repaired stays repaired, with an effort the team can keep up | [11 Keeping it that way](../../.claude/skills/accessibility-assessment/checklists/11-guards.md), with the question who clarifies the legal duties |

New here:

- [01 The journeys](../../.claude/skills/accessibility-assessment/checklists/01-journeys.md): a task counts only when it is finished, including the emails in between. Rules checked one by one don't show that.
- [08 Plain language](../../.claude/skills/accessibility-assessment/checklists/08-plain-language.md): many users are older and rarely use web tools, so words decide as much as technology.
- [10 Map, embedded form, emails, downloads](../../.claude/skills/accessibility-assessment/checklists/10-other-surfaces.md): places where people meet the app without seeing one of its ordinary pages.

## Operational readiness

Can the app be run safely day after day: is a failure noticed, can everything be recovered, can a release be taken back, and does somebody know how? It judges the operation, not the code.

| Question set | Intention | Here |
|---|---|---|
| Monitoring and metrics | No part of the system may fail unseen; what isn't watched has to be known | [01 Noticing that something is wrong](../../.claude/skills/ops-readiness-assessment/checklists/01-noticing.md) |
| Alerting and on-call | A signal must reach a person who can act, and not tire them with noise | Merged into [01](../../.claude/skills/ops-readiness-assessment/checklists/01-noticing.md): with so few alerts, seeing and telling are one question |
| Service levels and error budgets | "Reliable enough" should be agreed, so that effort goes where it matters | Merged into [01](../../.claude/skills/ops-readiness-assessment/checklists/01-noticing.md) as "How good is good enough?": a few sentences instead of a system of targets |
| Backup and restore | A backup counts only once it has been restored, completely and from another place | [04 Backup and restore](../../.claude/skills/ops-readiness-assessment/checklists/04-backup-and-restore.md); added what an old backup wrongly brings back, such as deleted people |
| Disaster recovery and continuity | The loss of the machine, the provider or the only expert must not be the end | [05 Losing the server or a person](../../.claude/skills/ops-readiness-assessment/checklists/05-losing-server-or-person.md) |
| Degradation and resilience | One failed service must not take the main path with it, and repeating must do no harm | [03 When something else is down](../../.claude/skills/ops-readiness-assessment/checklists/03-dependencies-down.md); the mail server is in the center, because every login depends on it |
| Deployment and rollback | A bad release must be stopped or taken back, with its changes to the database | [06 Releases, migrations and the way back](../../.claude/skills/ops-readiness-assessment/checklists/06-releases-and-rollback.md) |
| Runbooks and incidents | Somebody who didn't write the instructions must be able to follow them under pressure | [08 Procedures and emergency access](../../.claude/skills/ops-readiness-assessment/checklists/08-procedures.md) |
| Capacity and resources | Nothing that is limited may run out without a warning | [09 Limits of one container](../../.claude/skills/ops-readiness-assessment/checklists/09-limits.md) |
| Secrets and configuration | Secrets, certificates and settings must be replaceable and recoverable, and not drift apart | [10 Settings, secrets and upkeep](../../.claude/skills/ops-readiness-assessment/checklists/10-settings-and-upkeep.md); added the end of support for images and packages |

New here:

- [02 Scheduled jobs](../../.claude/skills/ops-readiness-assessment/checklists/02-scheduled-jobs.md): reminders and the promised deletion of data are started from outside the app. If a task is missing, the app can't notice, so somebody else has to.
- [07 Running several chapters](../../.claude/skills/ops-readiness-assessment/checklists/07-several-chapters.md): adding, closing and deleting a chapter must work by the book and never disturb the others.
- Emergency login in [08](../../.claude/skills/ops-readiness-assessment/checklists/08-procedures.md): without email nobody gets in, so the way around it has to be practiced.
- The calendar as a measure: the same gap weighs more shortly before an election.

## Tests and quality checks

Do the tests check the right things in the right place, would they really fail if something important broke, and does a failure stop the release?

| Question set | Intention | Here |
|---|---|---|
| Strategy and shape | The distribution of tests follows the risks of the architecture instead of habit or an outdated plan | [01 What is tested where](../../.claude/skills/qa-assessment/checklists/01-layers.md) |
| Right kind of test | No risk is tested in a layer that can't see it, and no simple rule needs a slow test | Merged into [01 What is tested where](../../.claude/skills/qa-assessment/checklists/01-layers.md) |
| Amount of coverage | Untested areas are known instead of hidden behind an average | Merged into [02 What must not break](../../.claude/skills/qa-assessment/checklists/02-critical-rules.md) and the inventory of the skill. No target percentage: the app doesn't measure coverage, and a number says less than the rules that are guarded |
| Strength of the assertions | Green means correct, not merely executed | [03 Tests that can fail](../../.claude/skills/qa-assessment/checklists/03-tests-that-can-fail.md), with small experiments instead of a mutation tool |
| Critical paths | Test effort goes where a mistake does the most harm | [02 What must not break](../../.claude/skills/qa-assessment/checklists/02-critical-rules.md), with the harms of this app: political opinions, logins, emails to the wrong people |
| Design of test cases | Borders, refusals and combinations are tried, not only the normal case | [04 Limits, refusals and odd cases](../../.claude/skills/qa-assessment/checklists/04-edge-cases.md) |
| Isolation and determinism | A failure always means a mistake in the code, so that people keep believing the tests | [09 Same result every time](../../.claude/skills/qa-assessment/checklists/09-repeatable-runs.md) |
| Test data | Data for tests is realistic, defined once and doesn't tie tests to each other | Merged into [09 Same result every time](../../.claude/skills/qa-assessment/checklists/09-repeatable-runs.md) and [13 Upkeep](../../.claude/skills/qa-assessment/checklists/13-upkeep.md) |
| Mocks and outside services | A stand-in doesn't hide that the real service fails or has changed | Split into [05 Mocks and the real database](../../.claude/skills/qa-assessment/checklists/05-mocks-and-database.md) and [08 Mail, maps and files](../../.claude/skills/qa-assessment/checklists/08-outside-services.md) |
| End-to-end tests | A few reliable tests cover the journeys that matter, in the browsers people use | [07 Tests in the browser](../../.claude/skills/qa-assessment/checklists/07-browser-tests.md) |
| Component tests | Behavior of the interface doesn't fall between fast logic tests and slow browser tests | No set of its own: a question in [01 What is tested where](../../.claude/skills/qa-assessment/checklists/01-layers.md), because recorded pages and browser tests already cover much of it |
| Gates and updates | Nothing untested ships, updates of packages included | [11 Gates before a release](../../.claude/skills/qa-assessment/checklists/11-gates.md) |
| Static analysis | Whole classes of mistakes are caught before a test runs, and switched-off rules are a decision | [12 Types, lint and convention tests](../../.claude/skills/qa-assessment/checklists/12-static-checks.md) |
| Maintainability and debt | The tests stay fast and understandable enough that people run and extend them | [13 Upkeep](../../.claude/skills/qa-assessment/checklists/13-upkeep.md) |

New here:

- [06 Golden masters](../../.claude/skills/qa-assessment/checklists/06-golden-masters.md): recorded pages, emails and downloads are a main pillar of these tests, and worth only as much as the attention paid when they are updated.
- [10 Changes to the database](../../.claude/skills/qa-assessment/checklists/10-migrations.md): migrations run unattended on the only real data, so they need checks of their own.
- The isolation test between chapters, part of [05 Mocks and the real database](../../.claude/skills/qa-assessment/checklists/05-mocks-and-database.md): data of one chapter must never reach another.
- Tests that enforce conventions, part of [12 Types, lint and convention tests](../../.claude/skills/qa-assessment/checklists/12-static-checks.md): they should lead to the right fix, not to a way around them.

## API

The question of the whole domain: is the API a contract that its callers can rely on, with predictable addresses, honest status codes, checked input and no surprises when requests repeat, fail or come from an older version of a page?

| Question set | Intention | Here |
|---|---|---|
| Resource design | Addresses should be so regular that nobody has to look them up, and state changes must be recognizable as such. | [01 Routes and methods](../../.claude/skills/api-assessment/checklists/01-routes-and-methods.md) |
| HTTP semantics | Browsers, proxies and clients act on methods, status codes and headers. If those lie, data is changed by accident, or failures pass as success. | Split: methods in [01](../../.claude/skills/api-assessment/checklists/01-routes-and-methods.md), status codes in [03 Status codes and errors](../../.claude/skills/api-assessment/checklists/03-status-codes-and-errors.md), headers of files in [10](../../.claude/skills/api-assessment/checklists/10-uploads-and-downloads.md) |
| Shape of requests and responses | One shape and one meaning per field, so that clients need no special cases, lists stay bounded and nothing internal leaves by accident. | [02 Responses and their types](../../.claude/skills/api-assessment/checklists/02-responses-and-types.md) |
| Error handling | Every failure should tell the caller what happened and what to do, without revealing internals. | [03 Status codes and errors](../../.claude/skills/api-assessment/checklists/03-status-codes-and-errors.md), extended by the way from code to text in two languages |
| Input validation | No input reaches the logic unchecked, and gaps don't come back with new endpoints. | [04 Input](../../.claude/skills/api-assessment/checklists/04-input.md) |
| Security by design | A second look from the angle of the design: may this caller do this, with this object, this often? | [05 Who gets what](../../.claude/skills/api-assessment/checklists/05-who-gets-what.md), much shorter, because the security assessment covers attacks |
| Documentation | The description must match what the API does, or it misleads those who build on it. | No published description here, because only our own pages call the API. What remains (types from the handlers, texts that name routes) is in [02](../../.claude/skills/api-assessment/checklists/02-responses-and-types.md) and [11](../../.claude/skills/api-assessment/checklists/11-tests-and-conventions.md) |
| Efficiency | Responses should stay fast and small as data grows. | Left to the performance assessment, so that queries are judged in one place |
| Reliability | Double clicks, crashes and slow services must not leave half-finished or doubled results. | [06 Repeats and side effects](../../.claude/skills/api-assessment/checklists/06-repeats-and-side-effects.md) and [07 Services the API calls](../../.claude/skills/api-assessment/checklists/07-services-the-api-calls.md) |
| Observability | After an incident, the existing logs must be enough to find out what happened. | [08 Cron, health and logs](../../.claude/skills/api-assessment/checklists/08-cron-health-and-logs.md) |
| Tests of the contract | A rule only stays true if breaking it turns a test red. | [11 Tests and conventions](../../.claude/skills/api-assessment/checklists/11-tests-and-conventions.md) |
| Versions and evolution | Old clients keep calling for a while after a release; that time must be planned for. | [09 Old links and open tabs](../../.claude/skills/api-assessment/checklists/09-old-links-and-open-tabs.md), centered on emails, calendars, QR codes and embedded forms |
| Consistency for developers | Each exception is something people must remember, and new code copies old mistakes. | [11 Tests and conventions](../../.claude/skills/api-assessment/checklists/11-tests-and-conventions.md) |

New here:

- **Cron endpoints** (in 08): scheduled tasks call the API without anybody watching, so their answer must show that something was left undone.
- **Uploads and downloads** ([10](../../.claude/skills/api-assessment/checklists/10-uploads-and-downloads.md)): Excel import, exports, text for Signal and calendar files must arrive complete and be readable in the programs people use.
- **Partial success** (in 02): one signup can cover several actions, and each result has to reach the person.
- **Answers given before the handler** (in 01): hosts, archived chapters and old IDs are decided in the proxy.

## Architecture

Are the parts of the system cut and connected in a way that lets a small team change one of them safely, and is the structure in the docs the one in the code?

| Question set | Intention | Here |
|---|---|---|
| Module boundaries and layers | Every rule has one home, outside of the code that handles requests, so that a second caller can't miss it and no file becomes the place for everything | [01 Layers and responsibilities](../../.claude/skills/architecture-assessment/checklists/01-layers-and-responsibilities.md), extended by `src/proxy.ts` |
| Dependency direction and coupling | A change stays local: no cycles, no reaching into the inside of other parts, no shared folder that collects everything | [02 Dependencies](../../.claude/skills/architecture-assessment/checklists/02-dependencies.md), extended by the border between server and browser |
| Abstractions and interfaces | Services of others can be replaced or fail without the rest noticing; no layers that only add steps | [03 Services outside of the app](../../.claude/skills/architecture-assessment/checklists/03-services-outside-of-the-app.md); superfluous layers are in [06 Recurring patterns](../../.claude/skills/architecture-assessment/checklists/06-recurring-patterns.md) |
| Domain model and shared language | The model rules out wrong states, each life cycle has one owner, and one concept has one name everywhere | [04 Domain model and vocabulary](../../.claude/skills/architecture-assessment/checklists/04-domain-model-and-vocabulary.md) |
| Structural naming | Names and places can be guessed, and there is no second naming world between database and page | merged into [04 Domain model and vocabulary](../../.claude/skills/architecture-assessment/checklists/04-domain-model-and-vocabulary.md): one language in schema, API and code leaves little to map |
| Design patterns and idioms | Patterns earn their place, are applied the same way everywhere, and work in the background doesn't fail silently | [06 Recurring patterns](../../.claude/skills/architecture-assessment/checklists/06-recurring-patterns.md) |
| Frontend architecture | Several user interfaces share what is the same instead of drifting apart as copies | [07 Pages, languages and themes](../../.claude/skills/architecture-assessment/checklists/07-pages-languages-and-themes.md): here, it is areas, languages, themes and the embedded form within one app |
| Configuration and environments | The same build runs everywhere, and a missing setting stops the start instead of causing wrong behavior later | [08 Configuration and start](../../.claude/skills/architecture-assessment/checklists/08-configuration-and-start.md) |
| Packages in one repository | What is shared is shared on purpose, dependencies point one way, and each program can be built by itself | [09 Other programs, one codebase](../../.claude/skills/architecture-assessment/checklists/09-other-programs-one-codebase.md): there are no packages, but scripts, tools and jobs that use the code of the app |
| Drift between docs, decisions and code | People act on docs, so docs and decisions have to be true, and boundaries need a check by machine | [10 Docs, decisions and guards](../../.claude/skills/architecture-assessment/checklists/10-docs-decisions-and-guards.md), with the guards as a subject of their own |

New here:

- [05 Chapters as a boundary](../../.claude/skills/architecture-assessment/checklists/05-chapters-as-a-boundary.md): forgetting something when working with several chapters should cause an error, not show the data of others.
- State in the memory of one process, in [09](../../.claude/skills/architecture-assessment/checklists/09-other-programs-one-codebase.md): the assumption that there is only one should be known before somebody starts a second.
- What the lint rules and guard tests really cover, in [10](../../.claude/skills/architecture-assessment/checklists/10-docs-decisions-and-guards.md): a check that is trusted and has a gap is worse than a known gap.

## Clean code

Can somebody who doesn't know the code understand and change it without causing a mistake that nobody notices?

| Question set | Intention | Here |
|---|---|---|
| Duplication | A decision is changed in one place, not in one of several; similar lines alone are no problem | [01 Duplicated knowledge](../../.claude/skills/clean-code-assessment/checklists/01-duplicated-knowledge.md) |
| Naming | Names tell the truth, so that readers don't have to open everything | [02 Names](../../.claude/skills/clean-code-assessment/checklists/02-names.md) |
| Functions and methods | A function does one thing, and a call can be understood by reading it | [03 Functions and control flow](../../.claude/skills/clean-code-assessment/checklists/03-functions-and-control-flow.md) |
| Complexity | The number of cases stays small enough to think of all of them | merged into [03 Functions and control flow](../../.claude/skills/clean-code-assessment/checklists/03-functions-and-control-flow.md), because the same functions are read for both |
| Unused code | Nobody spends time on code without an effect | [05 Leftovers and code for the past](../../.claude/skills/clean-code-assessment/checklists/05-leftovers.md) |
| Unnamed numbers and constants | The meaning of a value is visible, and it is changed once | [06 Numbers and fixed values](../../.claude/skills/clean-code-assessment/checklists/06-numbers-and-fixed-values.md), with a focus on periods that people were promised |
| Comments and descriptions | Comments give reasons and are true; open work doesn't get lost | [07 Comments](../../.claude/skills/clean-code-assessment/checklists/07-comments.md) |
| Error handling | No failure disappears, and work in the background has somebody who notices | [08 Errors and async code](../../.claude/skills/clean-code-assessment/checklists/08-errors-and-async-code.md) |
| Code smells | Files with many reasons to change, data without a shape and changes that spread over many files are found before they cost mistakes | [04 Overloaded files and data that travels together](../../.claude/skills/clean-code-assessment/checklists/04-overloaded-files.md) |
| Consistency and idioms | Whoever knows one part can read the others, and gaps in the types are known | [09 Types and habits](../../.claude/skills/clean-code-assessment/checklists/09-types-and-habits.md); untyped values and unused variables are left to ESLint |

New here:

- Code for old links, files, IDs and variable names, in [05](../../.claude/skills/clean-code-assessment/checklists/05-leftovers.md): it is needed, but somebody has to know for how long.
- Numbers that the privacy policy, emails and pages promise, in [06](../../.claude/skills/clean-code-assessment/checklists/06-numbers-and-fixed-values.md): code and promise must not drift apart.
- Test code, in [09](../../.claude/skills/clean-code-assessment/checklists/09-types-and-habits.md): tests are read whenever something fails, so they should be as clear as the app.

## Performance

The question of the whole domain: do pages load fast and react quickly for real people on real devices, and does the modest server behind them hold up under honest load, with measured numbers instead of impressions?

| Question set | Intention | Here |
|---|---|---|
| Bundle size | Visitors should only load the code for what they are doing, and somebody should notice when it grows. | [02 JavaScript and texts](../../.claude/skills/performance-assessment/checklists/02-javascript-and-texts.md) |
| Loading and rendering | The first visit decides whether somebody stays: content early, no jumping, quick reaction. | [01 The first visit on a phone](../../.claude/skills/performance-assessment/checklists/01-first-visit-on-a-phone.md) |
| Images, fonts and other files | Decoration must not cost more than the content. | [03 Fonts, pictures and the map](../../.claude/skills/performance-assessment/checklists/03-fonts-pictures-and-the-map.md) |
| Speed while using the pages | Lists, forms and shared state must stay quick when there is a lot of data. | [04 Using the pages](../../.claude/skills/performance-assessment/checklists/04-using-the-pages.md) |
| Cost of creating documents | The most expensive single task must not take down the server on which everything else runs. | The app creates no such documents. The same concern applies to Excel files, password hashes and address searches: [08 Excel and address search](../../.claude/skills/performance-assessment/checklists/08-excel-and-address-search.md) and [05 Work per request](../../.claude/skills/performance-assessment/checklists/05-work-per-request.md) |
| Load and capacity | Know for each limited resource when it's used up and how that shows, before a real peak finds out. | [10 Peaks and growth](../../.claude/skills/performance-assessment/checklists/10-peaks-and-growth.md), connections in [06 Database](../../.claude/skills/performance-assessment/checklists/06-database.md), background work in [07 Emails and scheduled tasks](../../.claude/skills/performance-assessment/checklists/07-emails-and-scheduled-tasks.md) |
| Caching and network | Don't transfer again what hasn't changed, and don't wait for things one after the other without need. | [09 Caching and transfer](../../.claude/skills/performance-assessment/checklists/09-caching-and-transfer.md), order of requests in [01](../../.claude/skills/performance-assessment/checklists/01-first-visit-on-a-phone.md) |
| Load tests and tools | Without measuring, all of it is guesswork; the means must fit a small team. | [11 Keeping it fast](../../.claude/skills/performance-assessment/checklists/11-keeping-it-fast.md), and "Measure first" in the skill |

New here:

- **Work per request** ([05](../../.claude/skills/performance-assessment/checklists/05-work-per-request.md)): every page is rendered at request time by one process, so its fixed costs and long calculations count for everybody.
- **Database** ([06](../../.claude/skills/performance-assessment/checklists/06-database.md)): queries, indexes and growth are judged here, with all chapters in one database.
- **Emails and scheduled tasks** ([07](../../.claude/skills/performance-assessment/checklists/07-emails-and-scheduled-tasks.md)): deliberate pauses between emails add up, and reminders are only useful in time.
- **Growth by chapters** (in 10): what one chapter's busy day does to the others, and which limit the next chapters reach first.
- **Map and address search** (in 03 and 08): services of others with rules and speeds of their own.

## Licenses

Do the licenses of everything the product is made of allow the way it is offered? The original question protects closed source from copyleft. This project is open source under the EUPL-1.2 and a fork, so here the question is whether it keeps the promises that the EUPL and the licenses of its parts demand.

| Question set | Intention | Here |
|---|---|---|
| Inventory of dependencies | Judge the packages that are really there, not a remembered list, and separate what is delivered from tools for development | "Inventory" in the [skill](../../.claude/skills/license-assessment/SKILL.md), with a command that needs no extra tool, and [03 What is delivered](../../.claude/skills/license-assessment/checklists/03-what-is-delivered.md) |
| License classes | Notice terms that endanger the business model early, the most dangerous first | "Classes" in the [skill](../../.claude/skills/license-assessment/SKILL.md), in a different order: copyleft can fit the EUPL, limits on use and unclear rights are the problem |
| Verification of each hit | Metadata is often wrong or offers a choice. No alarm before the license file has been read | [02 Dependencies](../../.claude/skills/license-assessment/checklists/02-dependencies.md) |
| Severity by placement | A license matters more in something that reaches others than in a tool on a developer's machine | "Severity" in the [skill](../../.claude/skills/license-assessment/SKILL.md) |
| Replacing a package | Whoever finds a problem also names a workable way out | "The report" in the [skill](../../.claude/skills/license-assessment/SKILL.md); accepting with a reason counts as a way out, too |
| Accepted risks and regressions | Decisions stay valid as long as their reason does, and new problems are noticed when a package is added | [02 Dependencies](../../.claude/skills/license-assessment/checklists/02-dependencies.md), section "Staying that way" |

New here:

- [01 Own license and origin](../../.claude/skills/license-assessment/checklists/01-own-license-and-origin.md): the fork may only exist as long as author, license, changes and source stay visible to everyone who uses it, also over a network.
- [03 What is delivered](../../.claude/skills/license-assessment/checklists/03-what-is-delivered.md): bundlers and slim images lose the notices that even the most generous licenses ask for.
- [04 Fonts, logos, pictures and map data](../../.claude/skills/license-assessment/checklists/04-fonts-logos-pictures-and-map-data.md): these belong to others, and a public repository passes them on.

## Overall

Is the app as a whole good enough for the people who rely on it, and what comes next? The [overall assessment](../../.claude/skills/overall-assessment/SKILL.md) has no questions about the code. It prevents three mistakes: trusting an old verdict although its findings are long fixed, overlooking an area that no single assessment covers, and working on the loudest finding instead of the most important one.
