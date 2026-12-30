# 10. Other servers

**Intent:** The app depends on a few servers of others: address search, map tiles, mail. None of them may be reached at an address an outsider chooses, get more data than needed, or bring the app down or into trouble by its answer.

## Address search

- [ ] Does any request to another server take its host, path or headers from a request or from a setting? Look at `src/lib/geocoding.ts`, then search for further calls.
- [ ] Who can start a search, directly or by saving, importing or changing settings? Can somebody without an account?
- [ ] One queue serves all chapters, so that the limit of the service is kept. Can one person block it for everybody, and is there an end to how long it can grow?
- [ ] Is the answer checked before it is stored or shown (numbers, ranges, text)?
- [ ] Is only the place of an action sent, never data of a volunteer?
- [ ] What happens after a timeout, a refusal or nonsense? Does the person learn that the point on the map is missing?

## Map tiles

- [ ] What does the tile server learn about visitors, and is it only contacted on pages with a map?
- [ ] Is the address of the tile server limited to https and one host, also when it comes from the environment?

## Mail server

- [ ] Is the connection always encrypted, and is the certificate checked? For which hosts is there an exception, and can it apply in production by accident?
- [ ] Is an address from a form ever used in a way that lets the mail server interpret more than one recipient?
- [ ] What does a failed delivery write to the email log and the container log: a password, a full address, the content?

## Fonts, scripts, images

- [ ] Do pages and emails load anything from a third party? Fonts are hosted in `public/fonts/` on purpose.
- [ ] Do links to other websites leak the address of an internal page or a token?
