# 7. Browser: scripts, CSP and embeds

**Intent:** A script of a stranger in the internal area would have all rights of the logged-in person, exports included. As the Content Security Policy allows inline scripts (settled, `CLAUDE.md`, "Constraints"), the only real protection is that no text from outside is ever treated as code.

## Text that could become code

- [ ] Is there any place that renders stored or received text as HTML, or builds a script, style or link address from it? Search for the sinks, then for indirect ones: map popups, tooltips, `window.open`, `location`, message texts with markup.
- [ ] The map attribution is inserted as HTML and comes from the environment only. Is that still so?
- [ ] Which links come from the settings, and does `chapter-schema.ts` allow only `http(s)` for each? Are they checked again when they are read?
- [ ] Which texts can a volunteer write that an expert or admin later sees (names, Signal name, address)? Follow one of them to every page that shows it.
- [ ] Which conditions does the decision for a CSP without nonces name, and do they all still hold?

## Policy

- [ ] Does every answer carry the policy, also redirects, errors, files and the not-found page? Which paths does the matcher in `src/proxy.ts` leave out?
- [ ] Is each allowed source still needed? What could be sent to the tile server, or loaded from it?
- [ ] Does the policy limit where forms may be sent to?
- [ ] Are the other headers in `next.config.ts` present in the standalone server, not only in development?

## Embedded form

- [ ] Can exactly the pages below `/embed/` be framed, by exactly the websites in the settings? Compare `isEmbedPath()` with the rule for `X-Frame-Options`, including language prefixes, upper case and encoded slashes.
- [ ] Which hosts does an entry with `*.` let in, and does the platform admin understand that when typing it?
- [ ] What does the embedded page send to its parent, and to whom? Does it accept messages?
- [ ] Which rights does the form have when a logged-in person opens it on another website? Does it show or send anything of their account?
- [ ] Can the surrounding website make somebody sign up, or read what is typed, without them noticing?

## What stays in the browser

- [ ] What is in cookies, `localStorage` and cached pages, and does it matter on a shared computer after logging out?
- [ ] Which settings and texts reach the browser through `publicSettings()` and `pageMessages()`? Is anything among them that only staff or the server should have?
- [ ] Does the built bundle contain source maps, server code, addresses of internal systems or a list of internal pages that matters?
