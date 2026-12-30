# 14. Tests that guard access

**Intent:** Several rules of this app are kept only because a test fails when somebody forgets them. Such a test is part of the protection, so it has to fail when it should, and must not be a source of secrets itself.

## Do they catch what they promise?

- [ ] For the route access test, the isolation test, the CSP test and the check for the unscoped database: which careless change would slip through? Think it through on paper for one new route, one new table and one new page. Don't change the code.
- [ ] Do lists of exceptions have a reason for every entry, and does something fail when an entry is no longer needed?
- [ ] Which security rules in `CLAUDE.md`, "Login" and "Several Chapters", have no test that would fail if they were broken?
- [ ] Do mocks answer the way the real thing does? Look for tests that would pass although the filter, the constraint or the role check is missing, because the fake doesn't apply it.
- [ ] Do checks for missing fields use typed names, so that they don't pass after a rename?
- [ ] Is the behavior tested that depends on several requests at once: the last place, a token used twice, a role changed during the login?
- [ ] Did findings of earlier audits that were fixed get a test? Answer this only in the comparison at the end.

## Do they always run?

- [ ] Which of these tests run in the Docker build, which only in CI or on a developer's machine? Can a release go out without the isolation test having passed?
- [ ] Is a test skipped, or does it accept errors in the console that would hide a blocked script or a failed request?

## Do they do harm?

- [ ] Do fixtures, golden masters and stored logins contain only invented people and secrets?
- [ ] Can a test or stub send a real email, call a real service or touch a database that isn't its own?
- [ ] Is there code in the app that exists only for tests, and could somebody switch it on in production?
