# 4. Only what is needed, only for those who need it

**Intent:** Data that was never collected or never shown can't harm anyone. This set looks for fields without a purpose and for people, roles or pages that see more than their task requires.

## Collecting

- [ ] What is each field of the signup form used for? Would the action still work without the last name, or with only one way to reach somebody?
- [ ] Are optional fields recognizable as optional, and does leaving them empty have no disadvantage?
- [ ] Is anything collected that no page, export or email uses any more?
- [ ] Do columns with times and versions (`lastActiveAt`, `deletionNoticeSentAt`, `createdAt`) each have a use that people have been told about?
- [ ] Does any form or hint invite people to write sensitive things into a free text?

## Seeing, inside of a chapter

- [ ] For every role, who sees names, addresses, phone numbers and Signal names of volunteers? Does the task require each one? Look at the signup list, the user administration, the statistics and the exports.
- [ ] An expert sees actions of their teams and those they created. Does access end when they change the team or the campaign is over?
- [ ] The list of volunteer accounts is a list of supporters. Who can open it, what does it show, and what do they need it for?
- [ ] Do experts see the addresses of colleagues for a reason?
- [ ] Is it traceable who exported or deleted data (`src/lib/audit.ts`), and is looking at it left out on purpose or by accident?

## Seeing, across chapters and in public

- [ ] What do the operator and the platform admins get to see in practice, and how does that compare with what they need? Consider the role of a platform admin in every chapter, the database, the server log and the mailbox for bounces.
- [ ] Can an admin of one chapter find out that somebody is active in another? One such case has been accepted in `docs/implementation/login.md`; are there others?
- [ ] What do public pages and public API answers show about contact persons? Compare the fields in `publicView()` in both action routes with what the pages need.
- [ ] Can visitors tell from numbers, error messages or times who has signed up or has an account? Consider actions with a single signup.
- [ ] After signing up, volunteers get the name, address and phone number of a contact person. Do contact persons know that, and can they use an address that isn't private?

## By default

- [ ] When a chapter, an account or an action is new, do the defaults share as little as possible?
- [ ] Do logs and error messages use IDs instead of names and addresses? Check the callers of `audit()` and `logServerError()`, and what a failed email writes into `EmailLog.status`.
- [ ] Do test data, golden masters, screenshots and example files in the repository contain only invented people?
