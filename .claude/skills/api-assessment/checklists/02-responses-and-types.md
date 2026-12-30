# 2. Responses and their types

**Intent:** a page must be able to trust the shape of what it gets. A field that is missing, has another type or means something else must fail in the compiler, not in front of a volunteer.

## Types that match the wire

- [ ] Does every page read responses through `readJson` with a type from `src/lib/api.ts`? Look for casts, interfaces of its own and `any` in pages and components.
- [ ] Is `res.ok` checked before the body is read as data? The type alone says nothing about an error body, and an error object treated as a list crashes the page.
- [ ] Does each route that sends more than one shape declare them as a union, and do `Extract` and `Exclude` in `src/lib/api.ts` still tell the variants apart?
- [ ] Does `Jsonify` cover everything routes send: dates, `null`, `undefined` (disappears), nested lists?
- [ ] Which values cross the border as plain strings with a meaning (day, "HH:MM", category, status)? Is it clear for each whether it's a day in Berlin or a moment in UTC?

## One meaning per field

- [ ] Is "nothing" expressed the same way everywhere (`null`, empty string, field missing)? Typical places: district `null` for all districts, last name, number of places, coordinates.
- [ ] Is the same thing called the same in every route, in the request and in the response?
- [ ] Do handlers answer with whole database rows? If so, would a new column in `prisma/schema.prisma` be sent to the browser without anybody deciding it?
- [ ] Do creating, reading and updating the same thing return a compatible shape, or does a page have to load again to see what it just saved?
- [ ] Are there fields in list responses that no caller reads?

## Partial success

- [ ] `POST /api/signups` answers per action. Does each page and the embedded form show the result of every selected action, also a mix of success and failure?
- [ ] Which other routes can succeed in part (import, change plus emails, invitation, chapter settings plus map search)? Does the answer say what didn't work, and does the page pass it on?
- [ ] Are messages such as `message: "…"` used by anyone, or do they only look like a result?

## Lists

- [ ] Which lists grow without a limit, and which are bounded by nature? Say for each what bounds it. A missing page number is a finding only with a scenario in which the list gets too long to use.
- [ ] Is the order fixed by the route, down to entries with the same date and time?
- [ ] Unknown or invalid filter values: ignored, or refused? Is it the same in the list and in the export of the same data, so that an export never contains more than the person saw?
