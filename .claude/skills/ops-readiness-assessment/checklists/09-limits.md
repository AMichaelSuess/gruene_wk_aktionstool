# 9. Limits of one container

**Intent:** One server with a fixed size carries everything, probably next to other projects. It may be small, but nobody should be surprised by a full disk or an occupied database during the busiest week. How fast pages are is a question for the performance assessment.

## What can run out

- [ ] List disk, memory, CPU, database connections, emails per hour and searches per second. For each: how full is it on a normal day, what happens at the end, and does anybody get a warning before? `[UNVERIFIED]` for values of the server.
- [ ] What grows without end: images and build cache, container logs, backups on the server, tables without a clean-up? Which tables does `cleanup-signups` empty, and which not?
- [ ] Do the containers have limits for memory, so that a mistake here doesn't take down neighbors, and the other way round?
- [ ] Does a build on the same server slow down the running app or push it out of memory?
- [ ] How many connections does the pool of the app open, and do two containers, the scripts, a tunnel and Prisma Studio fit in with it?

## The busy hour

- [ ] An email or a post sends some hundred people to the site within minutes. What is the first limit they hit, and is it one that locks out real volunteers?
- [ ] What occupies the server for long: an Excel import, a large export, the search for addresses, hashing passwords? Can two of them at once stop the app for everybody?
- [ ] How many signups and reminders per evening fit, and which number of chapters or actions is too many? Write the number down.

## Only one of it

- [ ] Which parts assume that exactly one instance runs? Search for state in memory and compare with the comments that say so.
- [ ] Is it written somewhere that a second instance needs changes first, where somebody would read it before setting the number of replicas?
- [ ] Is there a step between "as it is" and "rebuild everything", for example a bigger server? How long would the move take?
