# 11. Gates before a release

**Intent:** A test protects nobody unless it runs by itself and a failure stops something. This set follows a change from the editor to production and looks for a way around the checks.

Draw the map of gates for the report while going through this set.

## The way of a change

- [ ] Which check runs where: by hand, in CI for `main` and for pull requests, in the Docker build, before the container starts? What runs in only one of these places, and what in none?
- [ ] Development goes straight to `main`, on purpose. Who looks at a red run there, how soon, and what happens to the commits on top of it?
- [ ] Can a commit reach `production` without having passed CI? The deployment guide recommends a rule on GitHub for that; whether it is active can't be seen in the repository (`[UNVERIFIED]`, the maintainer can look it up)
- [ ] The Docker build runs only the unit tests. Is it written down that this is intended, and what would get through if someone relied on it alone?
- [ ] Does CI check the same thing that gets deployed: same Node version, same lockfile, same build? Is the image ever built and started before production builds it?

## Quality of the gates

- [ ] Could a step pass without having checked anything: no tests found, a filter that matches nothing, a warning instead of an error, a command whose exit code is lost? Look at `tools/check.mjs` and at the workflows
- [ ] When a run fails, does it leave enough behind to find the cause without repeating it?
- [ ] How long does it take from push to result? Is that short enough that people wait for it before releasing?
- [ ] Tests and checks outside of the two CI jobs (`npm run test:scripts`, the rehearsal of migrations, the bundling of the scripts in the image): when did each last run?
- [ ] In an emergency, is there an agreed short way, and does it catch up on the checks afterwards?

## Updates of packages

- [ ] Dependabot's pull requests go through CI. Would the tests notice changed behavior in the packages that carry weight: login, database, email, Excel, calendar dates, translation, schema validation?
- [ ] What do they not notice (looks, maps, notifications), and does anyone look before merging?
- [ ] Are updates that Dependabot ignores or that are pinned by `overrides` in `package.json` looked at from time to time? Is there a reason next to each?
- [ ] The base image isn't pinned, on purpose. What tells the team that a new patch of Node changed something?
