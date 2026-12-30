# 3. Rights of the people

**Intent:** A person who asks "what do you know about me, correct it, delete it" must get a complete answer within a month, even if they have no account and the chapter is run by volunteers who have never had such a request.

## Finding and handing out data

- [ ] If someone writes to the contact address of a chapter, who reads it, who answers, and does that person know how? Is there a short instruction with a deadline?
- [ ] How does the chapter find everything about one email address: signups, account, memberships, tokens, email log, actions with that person as contact? Can an admin do it in the app, or does it need access to the database?
- [ ] Which data would be missed: other spellings of the address, server log, backups, exported lists, mailboxes of contact persons?
- [ ] How does the chapter make sure that the person asking is the owner of the address, without asking for more data than necessary?
- [ ] What does a person with an account see on their own, and what is stored about them that no page shows, such as the time of the last login, the version of the consent, or the name an admin typed?
- [ ] Can a person take along the data they provided in a usable format (Art. 20), at least by hand?

## Correcting

- [ ] Can someone without an account correct a wrong phone number in a signup? If the only way is to unsubscribe and sign up again, does that work when an action is full?
- [ ] The email address of an account can't be changed by its owner. Is that explained, and who does it in a reasonable time?
- [ ] Do corrections reach those who already have the data, such as the contact person with yesterday's summary?

## Deleting and objecting

- [ ] Does deleting a volunteer account remove everything the consent and the privacy policy mention, in every chapter? Follow `deleteAccount()` through all tables, including what it leaves on purpose.
- [ ] What stays of an anonymized account (`src/lib/anonymize.ts`)? Can it still be linked to the person, for example through the actions they created or as contact person?
- [ ] Can someone who isn't a volunteer have their data deleted: an expert who leaves, a contact person without an account, a person who was signed up by a stranger and has lost the email?
- [ ] What happens to signups when the account with the same address is deleted? Does the page say so before the click?
- [ ] Unsubscribing leaves a trace with name and address in the email log. For how long, for what, and do people know?
- [ ] Can someone object to processing that rests on legitimate interest, or have it restricted? If this is done by hand, does the person who does it know how?

## When a chapter ends or moves

- [ ] Do all rights still work in an archived chapter: unsubscribing, keeping or deleting an account, reaching a person who answers?
- [ ] If a chapter wants to leave, how does it get its data, and how is it removed here? The plan lists the export of one chapter as left out for now. Is the condition for building it met?
