# 4. Input

**Intent:** nothing gets into the database, an email or a calendar file that a later step can't handle, and the person who typed it learns at once what is wrong.

## Coverage

- [ ] Does every body go through a schema from `src/lib/validators.ts` or `src/lib/chapter-schema.ts` before anything uses it? Look for fields read from the raw body.
- [ ] Query parameters: is each either checked or harmless when it's nonsense? Numbers, dates, lists of IDs, `format`, `group`, `locale`.
- [ ] IDs in a body: is each checked for existence in this chapter before it's written, with a clear error (`teamsExist()`, `districtExists()`), instead of failing at a foreign key?
- [ ] Which routes read a body without a limit of their own (`readJsonLimited()`), and what limits them instead? Compare public routes with those behind a login.

## Limits that make sense

- [ ] Does every text have a maximum, and does the longest value still work where it is used: card, email subject, Excel cell, calendar link?
- [ ] Do lists have a maximum number of entries?
- [ ] Are combinations checked that are only wrong together: end before start, both coordinates or none, phone or Signal name, fewer places than people signed up?
- [ ] Are values with a real-world meaning compared with real input: phone numbers with spaces or a foreign prefix, people with one name, long email addresses, umlauts in domains?
- [ ] Are the rules strict where text enters headers, links or files (line breaks, control characters), and no stricter elsewhere?

## One rule, one place

- [ ] Do form and server agree? Search the pages for checks of their own (patterns, `minLength`, `required`) and compare them with the schema. Which one refuses what the other accepts?
- [ ] Do the form for an action, the change of one and the Excel import accept the same values, apart from documented differences?
- [ ] Does cleaning up (trimming, lower case, line breaks) happen before the comparison with stored values, in every place that searches for an email address?
- [ ] Past dates: is "today" the day in Berlin in every check, also shortly after midnight and with a server in UTC?
- [ ] Are extra fields in a body ignored silently? If so, can a caller believe it changed something it didn't, such as a role or a status?
