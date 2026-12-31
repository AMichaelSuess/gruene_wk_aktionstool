---
name: worktree
description: Work on something larger in a second working copy with its own branch, database, dev server and test port, so the main copy stays free. Use for a feature, redesign or refactoring that touches many files or takes several rounds of feedback, when the main copy has uncommitted work of somebody else, or when the user asks for a worktree. Not for a small change in a free main copy.
---

# Work in a worktree

`npm run worktree` does the setup and the cleanup (`tools/worktree.mjs`). This skill is about what happens in between.

Never commit, merge, push or remove a worktree without the user's approval for that step. One approval covers one step.

## 1. Set up

From the main copy, with a short name for the work, which is also the name of the branch:

```bash
npm run worktree -- new <name>
```

It branches off `main` as committed. If the work builds on uncommitted changes in the main copy, tell the user first: the worktree doesn't have them.

The script prints the folder, the addresses and the command for the dev server. Start that in the background, wait until it answers, and give the user:

- the addresses of the chapters
- a login link, valid for 15 minutes: `npm run -s db:login-link -- <email> --chapter localhost:<port>` in the worktree. Use an account with the role the work needs; the passwords are those of the main copy

The database is a copy, so the user can change anything there. Mailpit is shared: the emails of all copies are in one inbox at `http://localhost:8025`, told apart by the port in their links. The browser shares its cookies between all ports of `localhost`: logging in as somebody else in one copy logs in there in the other one too. A private window avoids it.

## 2. Work

- Every command runs in the worktree. The shell may go back to the main copy between two commands, so start each with `cd <folder> &&`, and use absolute paths for files.
- Leave the main copy alone, also its dev server and its test runs.
- A new migration belongs to the database of the worktree only. The main copy gets it after the merge, with `npx prisma migrate dev` and `npx prisma generate`.
- Show pages that change to the user on the dev server early, and look at them yourself in both themes first.

## 3. Check and commit

`npm run check` and `npm run e2e`, both in the worktree. They have their own databases and ports, so they can run next to those of another copy. Don't change code while `npm run e2e` builds. If a test only fails while several copies run their tests, run it again alone before looking for a bug, and say so.

Then show what changed and ask whether to commit.

## 4. Bring it into main

Ask before each of these steps:

1. If `main` has moved on: merge it into the branch, in the worktree. Resolve conflicts there and run both checks again before completing the merge.
2. In the main copy, with nothing uncommitted: `git merge --ff-only <name>`. The result is exactly what was tested. If it is refused, `main` has moved again: back to 1.
3. Tell the user what their main copy needs now, e.g. `npm ci` after a change of the packages, or the new migrations.

A push is a separate decision of the user.

## 5. Clean up

Stop the dev server you started, ask, then from the main copy:

```bash
npm run worktree -- remove <name>
```

It deletes the folder, the branch and the databases, with everything the user changed while testing: say that when you ask. It refuses while there are uncommitted changes, commits missing in `main`, ignored files that nothing would bring back, or running servers. Look at what it names and ask the user; never get around it with `--force` or by deleting things by hand.
