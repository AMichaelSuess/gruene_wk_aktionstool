# 4. Backup and restore

**Intent:** Signups for the coming weekend exist in exactly one place. A backup is only worth something if it exists, is complete, lies elsewhere and has been brought back to life at least once by the people who would have to do it.

## Is there one?

- [ ] What has to be saved? Check for anything besides the database: variables and secrets in Coolify, tasks, labels at the reverse proxy, DNS entries. Files aren't stored by the app: is that still true?
- [ ] Does the automatic backup run, does it cover the right database, and does a failure reach somebody?
- [ ] How much is lost at worst? Think of a Friday evening with a backup from the night before. Is that acceptable in the last weeks of a campaign, or should it run more often then?
- [ ] Is a backup kept away from the server and its provider, and who can delete it? What if the account of the storage is lost?

## Has it been restored?

- [ ] When was a backup last restored, by whom, into what, and how long did it take? If never, that is a finding, however good the backup looks.
- [ ] Is there a way to restore into a second database and compare it, without touching production? `prisma/fingerprint-uuids.sql` can help.
- [ ] Do the steps in the guide say what to do before (stop the app) and after (which image fits this state, what has to be checked)?
- [ ] Can a single mistake be repaired, such as an action deleted by accident with all signups, or a chapter removed with `dist/delete-chapter.js`? Or is the only choice to put everything back for all chapters?

## What a restore brings back

- [ ] Signups and accounts that were deleted in the meantime return with an old backup. Do the jobs delete them again by themselves, and accounts that somebody deleted on purpose, too?
- [ ] People who withdrew a signup are signed up again. Emails to them would be wrong: is there a step to prevent that before the jobs start?
- [ ] Which links, sessions and passwords are valid again although they had ended?
- [ ] Would a restored database start sending emails, for example on a test system?

## How long are they kept?

- [ ] Does the retention set in the storage fit what the privacy policy promises about deletion?
- [ ] Do copies from rehearsals and exports lie around on the server or on somebody's computer?
- [ ] Is there an encrypted copy only one person can open?
