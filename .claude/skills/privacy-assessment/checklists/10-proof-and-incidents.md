# 10. Proof and incidents

**Intent:** A chapter must be able to show that it takes care of this data, and must act within 72 hours if something goes wrong. In a team of volunteers this only works if it was prepared on a quiet day.

## Documents

Most of these are outside of the repository. Ask for them, and mark what you can't see as `[UNVERIFIED]`.

- [ ] Does each chapter have a record of its processing (Art. 30 GDPR) that includes this app? The exception for small organizations doesn't help where sensitive data is processed. Check the current wording.
- [ ] Does the operator keep its own record as a processor (Art. 30(2))?
- [ ] Has somebody decided in writing whether an impact assessment is needed (Art. 35), given sensitive data, the number of people, and several chapters in one database? `docs/planning/multi-tenancy.md` wants this answered before the second chapter joins. Has it been, by whom?
- [ ] Is the DPO named in the settings really appointed, responsible for this chapter, and aware of the app? Does an appointment follow from § 38 BDSG or Art. 37 GDPR, and has the threshold in the law changed since the last look?
- [ ] Are the points for the DPO listed in `docs/deployment/coolify-deployment.md` ("Release with volunteer accounts") answered, and where are the answers?
- [ ] Is there a description of the technical and organizational measures that a chapter can attach to its contract? Which pages in `docs/` could it be made of?

## Rules for people

- [ ] Do experts, admins and platform admins learn, before they see data of volunteers, what they may do with it? Is it kept somewhere that they did?
- [ ] Does somebody check from time to time who still has access, to the app, the server, the mailboxes and the storage for backups?

## An incident

- [ ] Is there a page that says what to do, who decides, and how to reach the supervisory authority of the chapter? Would a volunteer find it on a Sunday evening?
- [ ] What would make somebody notice? Consider a wrong recipient of a list, a lost laptop with an export, a mailbox of an admin taken over, and access across chapters.
- [ ] Could the operator find out which people are affected, from the audit lines (`src/lib/audit.ts`) and other logs? Do these last long enough, and is it recorded what was in an export or only how many rows?
- [ ] An incident at the operator affects several controllers. Who informs the chapters, how fast (Art. 33(2)), and does each one know that the report to the authority is its own duty?
- [ ] Are there drafts for the report to the authority and for the message to the people affected (Art. 34)? With data about political opinions, a high risk for them is likely. How would they be reached when their signups have already been deleted?
- [ ] Are smaller incidents written down as well, even if nobody has to be informed (Art. 33(5))?

## Staying up to date

- [ ] What reminds a developer to think of privacy when a field, a provider, an export or an email is added? Look at the rules in `CLAUDE.md`, the tests of the legal pages, and the steps for a release.
