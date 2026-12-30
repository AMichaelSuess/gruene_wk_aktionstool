# 5. Forms that forgive

**Intent:** A mistake in a form should cost seconds, not the signup. People must know what is asked before they type, and what is wrong and how to fix it afterwards.

The two public forms, the signup (`SignupForm.tsx`) and the account (`NewAccountForm.tsx`), come first. They check their fields in different ways, so look at both.

## Before typing

- [ ] Does every field have a visible label that stays while typing, tied to the field?
- [ ] Is it clear which fields are required and which are not, in words? "Either phone or Signal" is the hardest rule here: is it said before the error, and at both fields?
- [ ] Formats that people have to know (Signal username, password rules, phone numbers): are they explained with an example, and does the explanation belong to the field for a screen reader?
- [ ] Is it said why the data is needed and how long it is kept, near the form and in one sentence?

## While typing

- [ ] Can the browser fill in name, email address and phone number (`autocomplete`) in every form that asks for them?
- [ ] Do phones show the right keyboard for each field, without unwanted capitals or corrections?
- [ ] Is the input accepted the way people write it: spaces, a leading `+49`, slashes in phone numbers, a space after the email address?
- [ ] Does pasting work everywhere, and can a password be made visible?

## When something is wrong

- [ ] After sending with three mistakes: are all of them shown, does the focus go to the first, and does a screen reader learn that there are any?
- [ ] Is each message tied to its field, checkboxes included, and does the field count as invalid until it is fixed?
- [ ] Does each message say what to do rather than what failed? Compare the section `validation` in the message files and the recorded texts in `src/__tests__/golden/validation/`
- [ ] Mistakes that only the server finds: do they appear at the field, or as one general sentence?
- [ ] Is everything the person typed still there after an error, a lost connection or a step back?

## Before it counts

- [ ] Do steps with consequences for others or for good (cancel an action, delete an account or a team, archive a chapter) name the consequence and let the person stop?
- [ ] Signups count at once, without a confirmation link, on purpose (`CLAUDE.md`, "Constraints"). Is a typo in the email address noticeable to the person all the same?
- [ ] Is anything asked twice within one task that the app already knows?
