# 2. Political opinions and legal basis

**Intent:** Data about political opinions may not be processed at all unless an exception applies. This set makes sure that every purpose has one that holds, instead of a checkbox that everybody trusts and nobody has examined.

## Basis per purpose

- [ ] Which purposes are there, and which basis does each one have under Art. 6 GDPR? Go through signup, confirmation and reminders, passing data on to contact persons, accounts, login emails, internal accounts, contact persons, statistics, logs, the map.
- [ ] Which of them reveal a political opinion, and which exception of Art. 9(2) does each one use in addition? Does the privacy policy name it for signups as well as for accounts?
- [ ] Would Art. 9(2)(d) cover some of it? It lets a party process data in its legitimate activities with suitable safeguards, but only about members, former members and people in regular contact with it, and only as long as nothing is disclosed outside of the party without consent. Does somebody who helps once count as being in regular contact? Is a provider or another chapter outside?
- [ ] If the answer is unclear, does the processing rest on explicit consent instead, and is only one basis claimed per purpose?
- [ ] Where legitimate interest is claimed (server log, map), has somebody weighed it in writing? Is it clear that this basis alone is not enough for sensitive data?

## Consent to a signup

- [ ] Is the checkbox empty at the start, on every form and in both languages, and does the server insist on it (`signupSchema` in `src/lib/validators.ts`)?
- [ ] Does the text next to it say who gets the data, what for, and that it is sensitive, clearly enough to count as explicit consent? Or does that only follow from the policy behind the link?
- [ ] Could the chapter show later that this person agreed, and to which wording? What is stored about it for a signup, compared with an account?
- [ ] Is the consent limited to coordinating the action? Is any contact made that goes beyond it, such as invitations to other actions through an exported list or a Signal group?
- [ ] Signups count without a confirmation link. That is a settled decision (`CLAUDE.md`, "No double opt-in"). Do the safeguards it relies on still exist, and does the owner of an address that somebody else entered learn what happened and how to undo it?

## Consent to an account

- [ ] Does what `src/lib/consent.ts` lists match what the account really stores and what it is used for?
- [ ] Was a text changed after it was live? Compare the git history with the versions.
- [ ] Are there changes since the last version that people would have to agree to again: more data, another purpose, more recipients? `needsConsent()` asks again in one case only.
- [ ] The name of the chapter is part of the text (`consentText()`). What happens to the proof if that name changes later?
- [ ] Can experts and admins refuse freely if refusing means that they can't do their task? Has the data protection officer confirmed the basis for them?

## Withdrawal and minors

- [ ] Is withdrawing as easy as agreeing, for a signup, for a volunteer account, and for an expert who has to write an email? Does everything really stop afterwards?
- [ ] Do people under 16 take part, for example through the youth organization? Does the app or the policy deal with it, and is that decision written down?
