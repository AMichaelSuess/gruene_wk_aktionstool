# 7. Recipients and other countries

**Intent:** Every company that gets data can lose it, use it or have to hand it over. This set makes sure that each one is known, has a contract if it needs one, gets no more than necessary, and is in a country where the data stays protected.

## Who receives something

- [ ] Which organizations receive personal data, according to code and deployment, not according to the policy? Consider hosting, storage for backups, email provider, operator, map tiles, address search, registry and monitoring of the container platform, DNS and certificate services, and support access to any of them.
- [ ] Is each one named in the privacy policy? Compare your list with `platformConfig()` in `src/lib/platform-config.ts`, which only knows some kinds of providers.
- [ ] What does each one receive exactly, and could it do with less?

## Contracts

- [ ] For each processor, is there an agreement under Art. 28 GDPR with the right partner? It is signed by the controller or, for the providers of the operator, by the operator as its processor. `[UNVERIFIED]`, the contracts are not in the repository.
- [ ] Before a second chapter goes live, does something make sure that its agreement with the operator exists? The app checks for the name of an operator. Who checks the rest?
- [ ] Does that agreement cover what really happens: platform admins with full access, the shared sender address, the mailbox that gets the bounces of all chapters, the providers used, deletion at the end?
- [ ] Do chapters learn beforehand when the operator changes a provider, so that they can object and update their policy?
- [ ] If the operator itself changes, what has to be agreed again, and are the steps written down?

## Requests from the server

- [ ] The server sends addresses to Nominatim (`src/lib/geocoding.ts`). Are those always public places, or can it be somebody's home or a spot named by a private person? What else does the request reveal, for example in the user agent?
- [ ] Is that service mentioned anywhere, and who runs it in which country?
- [ ] Are there other outgoing requests, also from build and framework (telemetry, update checks, image service)?

## Requests from the browser

- [ ] The map loads tiles from another server, which sees the IP address and the address of a party's website. Is the reason for loading it without a click still convincing, as described in the policy? How far does the shortened referrer help (`Referrer-Policy` in `next.config.ts`)?
- [ ] If the environment names another tile server, do provider, country and policy change with it? A wrong combination would make the policy untrue. Is that noticed?
- [ ] Does "Google Calendar" transfer anything before the person taps it, and nothing about the person afterwards?
- [ ] Are fonts, icons, scripts and pictures really all served by the app itself, in emails too? Check in the browser's network view of a local run.

## Other countries

- [ ] For each recipient, where is the server, and where is the parent company? If data can leave the EEA, which safeguard applies (adequacy decision, standard clauses)?
- [ ] Does the section "Übermittlung in Drittländer" still say the truth after the answers above?
