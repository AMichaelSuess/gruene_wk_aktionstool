# 8. Privacy policy and imprint

**Intent:** People decide to take part based on what they are told. This set compares every statement with the app as it is, because a policy that sounds good and isn't true does more damage than an incomplete one.

## True

- [ ] Take the German policy sentence by sentence: `src/app/[locale]/(public)/privacy/privacy-policy-de.tsx` and `account-sections-de.tsx`. For each factual claim, find the code, setting or document that makes it true. List those without one.
- [ ] Look closely at absolute words: "only", "never", "immediately", "no cookies at all", "anonymous", "automatically", "encrypted".
- [ ] Which of the last features changed the use of data without a change to the policy? Compare the git history of the privacy folder with that of `prisma/schema.prisma`, `src/lib/email-templates.ts` and `src/lib/excel.ts`.
- [ ] Is the date of the policy (`privacyPolicyDate`) changed when the text changes, given that it is a setting of each chapter and the text is code for all?

## Complete

- [ ] Does it contain what Art. 13 GDPR asks for: controller, DPO, purposes with their basis, legitimate interests, recipients, other countries, durations or how they are determined, rights, withdrawal, complaint, whether providing data is required, automated decisions?
- [ ] Does it say plainly that a signup can reveal a political opinion?
- [ ] Is everyone addressed who has data in the app? Volunteers are. What about experts, admins, people whose address somebody else entered, visitors of an embedded form?
- [ ] People who didn't enter their data themselves are owed information, too (Art. 14): contact persons typed in by an expert or imported from Excel, invited experts, the first admin of a chapter. When do they learn about it, and from whom?
- [ ] Does it mention server log and backups, with durations?

## In the right place

- [ ] Is the policy one tap away where data is entered: signup page, embedded form, account pages, and in the footer of emails?
- [ ] Is the most important part said right at the form, for people who never open the policy?
- [ ] Does the policy open from the embedded form without losing what was typed, and is it clear there that the chapter receives the data and not the website around the form?
- [ ] Are policy and imprint reachable without a login in every state of a chapter, also when it is closed?

## Per chapter and per language

- [ ] For a chapter with its own settings, does each part come out right: controller, DPO, supervisory authority of the right federal state, operator, hosting, email provider? Try at least the case "chapter is the operator" and the case "another one is".
- [ ] Can a chapter go live with a wrong but filled-in value, for example a DPO copied from another chapter who isn't responsible for it?
- [ ] Do both languages say the same? `src/__tests__/config/legal-pages.test.ts` compares structure, not meaning. Is it clear which version is binding?

## Imprint

- [ ] Does it name provider, address, a person or body that can represent it, and quick ways to get in touch, as § 5 DDG asks? Who is named as responsible for the content under § 18(2) MStV, and is that a natural person where the law wants one?
- [ ] If a chapter links to the imprint of its own website (`imprintUrl`), does that one cover this app?
