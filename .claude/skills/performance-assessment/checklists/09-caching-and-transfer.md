# 9. Caching and transfer

**Intent:** nothing should be loaded twice that hasn't changed, and nothing may be shown from a cache that has changed or belongs to somebody else.

- [ ] Which `Cache-Control` does each kind of answer have: pages, API, built files, fonts and pictures in `public/`? Read it from real answers, and decide for each whether that was chosen or happened.
- [ ] Second visit the next day: what is loaded again, what only checked, what neither?
- [ ] Fonts and pictures in `public/` have no version in their name. How long may browsers keep them, and how would a changed logo reach people?
- [ ] Are API answers with personal data kept out of every cache, and can an answer for staff never be shown to someone else on the same device?
- [ ] After a signup or a change: does the list show the new state at once, including the number of free places?
- [ ] List of districts and settings hardly ever change. Is it worth keeping them longer, or is the request too small to matter?
- [ ] Is text compressed on the way to the browser: page, script, styles, JSON, calendar file? Who does it, app or reverse proxy, and does it happen twice? Locally only the app can be checked; what the proxy does is `[UNVERIFIED]` until somebody looks at a real answer.
- [ ] Do permanent redirects and those that must not be remembered have the right headers?
- [ ] How large are the answers of the big lists compressed, with descriptions of realistic length? Is there a part the page never shows?
- [ ] Are connections to other servers made early enough where they are needed, and avoided where they aren't?
