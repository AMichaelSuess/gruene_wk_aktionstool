# 5. Losing the server or a person

**Intent:** Everything runs on one machine, and few people know how. That is a sensible choice for this app, as long as another person can set it up again elsewhere, in a time that a campaign survives.

## The server is gone

- [ ] Could somebody rebuild the app on a new server with only the repository, the password manager and a backup? Walk through the guide in this order and note each piece of information that exists nowhere else.
- [ ] Is each value of the running configuration recorded outside of Coolify, or could the list be made again? Remember variables that have no effect any more, and values that are only in the database.
- [ ] A fresh database is filled from variables, a restored one brings its settings along. Does the guide say which way applies after a loss, and does the start behave well in both cases?
- [ ] What is lost if `NEXTAUTH_SECRET` can't be recovered, and is anything encrypted or signed that would be gone for good?
- [ ] How long until each chapter's address leads to the new server? Who can change each DNS entry, and how long are the old ones remembered?
- [ ] Is there an estimate for the whole way, and does the team know it?

## The provider or an account is gone

- [ ] What happens if the hosting, storage, mail or GitHub account is locked, unpaid or taken over? Which of them are in the name of one private person?
- [ ] Can the current state be deployed without GitHub?
- [ ] Is there an image or a tested way to build an old commit if a base image or package has disappeared?

## The person is gone

- [ ] For each access (server, Coolify, DNS, GitHub, mailbox, storage, password manager): who has it besides the maintainer, does it still work, and is a second factor bound to one phone?
- [ ] Would that second person find the right document, and could they follow it? The best proof is that they did it once.
- [ ] Are there always at least two active admins and somebody who can appoint a platform admin?
- [ ] What must be done when somebody with access leaves the team? Is there a list?

## In the meantime

- [ ] What do experts do while the app is down: do they have a recent export of their signups, and is it allowed to keep one?
- [ ] How are volunteers and chapters told? The app can't send an email about itself being down.
- [ ] If personal data was lost or seen by strangers, who decides within the legal deadline whether to report it, and where is that written?
