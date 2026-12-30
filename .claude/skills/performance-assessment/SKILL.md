---
name: performance-assessment
description: Assesses how fast the app is for people and how much it can take - first visit on a phone, JavaScript, fonts, map, long lists, database queries, email batches, Excel import, peaks and growth to more chapters on one server. Use when pages feel slow, before a campaign or a new chapter, or after larger changes to pages, queries or dependencies.
---

# Performance assessment

Question: **can a volunteer with an old phone and a weak connection sign up without waiting, and does one small server cope with the busiest week of a campaign?**

Two moments matter most. Someone scans a QR code at an info stand and opens the list of actions for the first time, with nothing in the cache. And a newsletter goes out, so that many people do this within minutes, while the evening emails for all chapters are being sent. The internal area is used by few people, mostly on computers; there it's about long lists and slow saving.

Read [docs/assessments/method.md](../../../docs/assessments/method.md) first; it applies in full. The report goes to `docs/assessments/performance/performance-assessment-YYYY-MM-DD.md`.

## Borders

| Topic | Assessment |
|---|---|
| Somebody overloads the app on purpose | security. Here: honest use, even if there is a lot of it |
| What a caller gets when something takes too long or is repeated | api |
| Alerts, disk, memory limits of the container, backups | ops-readiness. Here: which limit is reached first, and how it shows |
| Movement, focus, readability | accessibility. Here: content that jumps while loading |
| Speed of tests and builds | qa |
| Requests to other servers and what they learn | privacy. Here: what they cost in time |

## Where to look

Verify these facts first; the code wins.

- The public pages in `src/app/[locale]/(public)/` and `src/app/[locale]/embed/`: the server renders the frame at request time, the browser then loads actions and districts from the API
- What the browser is given: `src/app/[locale]/layout.tsx`, `src/app/providers.tsx`, `pageMessages()` in `src/i18n/messages.ts`, `src/app/globals.css`, `public/`
- `src/components/ActionMap.tsx`: Leaflet, loaded only when somebody opens the map; tiles come from another server
- What runs for every request: `src/proxy.ts`, `src/lib/chapter-settings.ts` (kept for 60 seconds), the session in `src/lib/auth.ts`
- Database: `prisma/schema.prisma`, `src/lib/prisma-client.ts` (connections), `src/lib/chapter-db.ts` (every query is limited to a chapter)
- Slow by nature: `src/lib/cron-guard.ts` (pauses between emails), `src/lib/geocoding.ts` (queue), `src/lib/excel.ts`, bcrypt in `src/lib/credentials.ts`
- Server: one container and one PostgreSQL, see `docs/deployment/coolify-deployment.md`

## Measure first

A claim about size or time needs a number and the way it was obtained. Without one it is marked `[UNVERIFIED]`.

`npm run e2e:ui` builds the app for production, resets the test database and serves it on port 3300 while its window is open. Measure there with the developer tools of a browser: cache off, a slow mobile network, a slowed processor. `next dev` says nothing about size or speed.

```bash
# When was the build made? An old one says nothing about the current code
stat -c '%y' .next-e2e/BUILD_ID

# Compressed size of the built files, largest first
for f in .next-e2e/static/chunks/*; do [ -f "$f" ] && printf '%7d %s\n' "$(gzip -c "$f" | wc -c)" "$f"; done | sort -rn | head -20

# Compressed JavaScript of each page: its own files plus those of the framework, without what is loaded later (the map)
node -e '
const { globSync, readFileSync } = require("fs"), { gzipSync } = require("zlib"), path = require("path");
globalThis.__RSC_MANIFEST = {};
for (const file of globSync(".next-e2e/server/app/**/page_client-reference-manifest.js")) {
  require(path.resolve(file));
  const [route, { entryJSFiles }] = Object.entries(globalThis.__RSC_MANIFEST).at(-1);
  const { rootMainFiles } = JSON.parse(readFileSync(file.replace("_client-reference-manifest.js", "/build-manifest.json"), "utf8"));
  const files = new Set([...rootMainFiles, ...Object.values(entryJSFiles).flat()].map((name) => name.replace("/_next/", "")));
  console.log([...files].reduce((sum, name) => sum + gzipSync(readFileSync(".next-e2e/" + name)).length, 0), route);
}' | sort -rn

# Size of the texts by section
node -e 'const m = require("./messages/de.json"); for (const k in m) console.log(JSON.stringify(m[k]).length, k)' | sort -rn

# Pictures and fonts
find public -type f -size +10k -printf '%s %p\n' | sort -rn

# Queries that return lists, and indexes
grep -rn "findMany(" src/app/api src/lib
grep -nE "^model|@@index|@@unique|@unique|@@id" prisma/schema.prisma
```

The command for JavaScript reads internal files of Next.js. If an update has changed them, take the sizes from the browser.

For questions about growth, create a throwaway database with invented data (`src/__tests__/isolation/database.ts` shows how one is set up and removed) and look at `EXPLAIN (ANALYZE, BUFFERS)`. State the assumed amounts: chapters, actions, signups per action, for today and for the plan in `docs/planning/multi-tenancy.md`.

For load, use only the local build. The rate limits count per address, so requests from one machine are soon refused; that is right and not a measurement of capacity. Never put load on production, the map search or the tile server.

## Standards as a lens

- Core Web Vitals on a phone: largest content within 2.5 s, reaction to input within 200 ms, layout shift at most 0.1. Values from one local run are hints, not a verdict about real visitors.
- For the server, ask for each limited resource (processor, memory, database connections, mail server, map search): how busy, what waits, what fails first?

## Decisions to check, not to reopen

- Every page is rendered at request time, because settings and languages are read while the app runs (`CLAUDE.md`).
- One container; rate limits, queue and guards live in its memory (`src/lib/rate-limit.ts`).
- 25 to 45 seconds between two emails of a job (`src/lib/cron-guard.ts`), one address search per second, a limited number per import (`src/app/api/actions/import/route.ts`).
- Fonts are served by the app itself, without a CDN (privacy).
- The app is built for a handful of chapters (`docs/planning/multi-tenancy.md`).

Several of them multiply with the number of chapters. Work out for each when it stops working; that point is a finding only if it's in reach.

## Severity

| Level | In this domain |
|---|---|
| CRITICAL | At a load to be expected in a campaign, the app stops answering, or signups fail |
| HIGH | On an ordinary phone the public pages are so slow that people give up; reminders don't arrive in time; an ordinary action by one person blocks everybody |
| MEDIUM | Noticeable waiting in a frequent task; a limit without reserve that the next chapter or campaign reaches |
| LOW | Saves bytes or milliseconds nobody notices |

## Checklists

1. [The first visit on a phone](checklists/01-first-visit-on-a-phone.md)
2. [JavaScript and texts](checklists/02-javascript-and-texts.md)
3. [Fonts, pictures and the map](checklists/03-fonts-pictures-and-the-map.md)
4. [Using the pages](checklists/04-using-the-pages.md)
5. [Work per request](checklists/05-work-per-request.md)
6. [Database](checklists/06-database.md)
7. [Emails and scheduled tasks](checklists/07-emails-and-scheduled-tasks.md)
8. [Excel and address search](checklists/08-excel-and-address-search.md)
9. [Caching and transfer](checklists/09-caching-and-transfer.md)
10. [Peaks and growth](checklists/10-peaks-and-growth.md)
11. [Keeping it fast](checklists/11-keeping-it-fast.md)

## About the report

- The appendix has the measured values in a table (page, compressed JavaScript, fonts, requests, time to the list on the simulated phone; query, rows, time), with device and network settings, so that the next run can compare.
- Every fix names the expected gain in numbers and what it costs in complexity. A second server, an external cache or a CDN is only suggested with a calculation that the simple measures aren't enough.
