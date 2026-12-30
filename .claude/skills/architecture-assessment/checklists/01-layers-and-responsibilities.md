# 1. Layers and responsibilities

**Intent:** A rule that lives in the wrong place gets missed by the next caller. Whoever changes a rule should find one place that decides it, and whoever adds a second way in (a route, a script, a job) should get the rule without copying it.

## Route handlers

- [ ] Pick the largest handlers in `src/app/api/`. Which of their steps are about the request (who, what, which answer), and which are rules of the app that another caller would need as well?
- [ ] Is it predictable when logic moves to `src/lib/` and when it stays in the handler, or does it depend on who wrote it and when? Compare a few pairs, such as the routes for chapters and those for actions.
- [ ] Where two routes answer the same question in two forms (page and download, public and internal, list and detail), do both get the answer from the same code?
- [ ] If an action were cancelled, changed or deleted by something other than its route, which consequences (emails, statistics, audit log) would be lost?

## Shared code

- [ ] Can each file in `src/lib/` be described in one sentence without "and"? Which ones have become a collection?
- [ ] `src/lib/` is one flat folder. Does a newcomer find the files that belong together, for example everything about the settings of a chapter, or everything about links in emails?
- [ ] Do file names tell which modules hold rules, which talk to a service and which are plain helpers?
- [ ] Are there functions in `src/lib/` that build a `NextResponse` or read a request? Is it clear that those are only for routes?

## Pages

- [ ] Which decisions do pages make on their own (what a role may do, whether an action has started, what counts as full), and does the server make the same ones from the same source?
- [ ] Are pages that hold several independent tasks split where the tasks separate, or by accident of size?

## Requests before they reach a route

- [ ] `src/proxy.ts` handles host, language, session, origin check, old links, archived chapters and the Content Security Policy. Is the order of these steps deliberate and explained, and can one be changed without knowing the others?
- [ ] Which rules exist both in the proxy and behind it? Is it clear which of the two is the protection and which is only navigation?
