# 9. Browser storage, map and embedding

**Intent:** The app has no cookie banner, and that is a promise: nothing is stored or read on a visitor's device that they didn't need or ask for (§ 25 TDDDG). This set checks that no feature or library has quietly broken it, and that the form on foreign websites keeps it, too.

## What is stored

- [ ] In a fresh browser profile on a local run, which cookies and storage entries exist after: opening the home page, signing up, opening the privacy policy, opening the login page without logging in, logging in, choosing a language, filtering the list of actions, logging out? Write down name, content, duration and who sets it.
- [ ] Is each entry necessary for something the person asked for? Judge the duration as well as the existence: session, trusted browser, language, filters.
- [ ] Compare the list with the section on cookies in the policy, above all with what it says about people without an account.
- [ ] Language is remembered only for those who choose it under "Mein Konto" (`CLAUDE.md`, "Route Structure"). Does the code still keep to that, or does another route set the cookie (`LANGUAGE_COOKIE`)?
- [ ] Are the filters in the local storage of the internal area free of personal data, and what remains on a shared computer after logging out?
- [ ] Does a library store something on its own? Look at the packages that run in the browser.

## No tracking

- [ ] Do links in emails contain anything that would show who opened or tapped them, beyond the token they need to work? Does the email provider add tracking of its own? `[UNVERIFIED]` without a real email.
- [ ] Do pictures in emails tell the server when somebody reads them, and does the log keep that?
- [ ] Do shared links and QR codes contain data about the person who shares them?

## Embedded form

- [ ] What does the browser of a visitor do while it shows the form on a chapter's website: which requests, which cookies, which map or other third party?
- [ ] What does the surrounding page learn? Check what `src/app/[locale]/embed/actions/[id]/page.tsx` sends with `postMessage`, and to whom.
- [ ] Is the consent asked for in the frame as good as the one on the signup page, including the link to the policy?
- [ ] Which websites may embed the form (`embedDomains`)? Do they all belong to the chapter, and who is responsible for tracking on those pages, right around a form for political data?
- [ ] Does `docs/embedding.md` tell the people who run the website what they have to do about their own privacy policy and cookie banner?
