# 1. Data map and responsibility

**Intent:** Nobody can protect, explain or delete data they don't know about, and no one feels responsible for data without an owner. This set finds every place with personal data and the organization that answers for it.

## People and data

- [ ] Which groups of people have data in the app? Consider volunteers without an account, volunteers with one, experts, admins, platform admins, contact persons of actions who may never have logged in, people somebody else signed up, and the data protection officers in the settings.
- [ ] Which columns in `prisma/schema.prisma` hold personal data, directly or through a link to a person (token hashes, `createdById`, times of the last login)?
- [ ] Which free texts can contain it although they aren't meant to: `Action.title`, `Action.description`, `EmailLog.status`, names of teams?
- [ ] Through which doors does data come in: signup page, embedded form, the pages behind login links, "Mein Konto", the user administration, the Excel import, the first admin of a chapter, the scripts in `prisma/`?
- [ ] Where does it exist outside of the database: server log, mailboxes, downloads, calendars, backups, memory of the process (`src/lib/rate-limit.ts`)?

## Who answers for it

- [ ] For every purpose, which organization decides, and which one only carries out? `docs/planning/multi-tenancy.md` says that a chapter is the controller and the operator its processor. Does the software behave that way?
- [ ] Is there anything the operator decides for its own purposes, for example what is logged, how long, or which providers are used for all chapters? What does that mean for its role?
- [ ] One account serves several chapters. Who is responsible for the account itself, for its consent and for deleting it when it is unused? The plan leaves this to the data protection officer. Has it been answered, and do consent text and privacy policy match the answer?
- [ ] If chapters decide together about shared accounts, is there an arrangement under Art. 26 GDPR, and can people see its essence?
- [ ] Is the maintainer, as a person with access to the server, covered by a role: employee, volunteer bound to confidentiality, or processor of their own?
- [ ] Does each legal unit named in the settings (`legalName`) really exist as one that can be a controller, or is it part of a larger association?
