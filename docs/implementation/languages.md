# Languages: how German and English work

The whole app is available in German and English: pages, emails, exports, calendar entries and legal pages. What
people type in (titles, descriptions, team names) isn't translated. The rules for everyday work are in `CLAUDE.md`
("Route Structure", "Key Lib Modules"), the terms in the [glossary](../glossary.md), the release steps in
[coolify-deployment.md](../deployment/coolify-deployment.md#release-with-the-translation).

## Which text is in which language

The first match decides:

| Text | Language |
|---|---|
| Page with `/de` or `/en` | The one in the address, whatever is saved |
| Page without a prefix | `User.locale` of the logged-in person, the cookie `language`, the browser, the default of the chapter |
| `/embed/…` without a prefix | The default of the chapter |
| Sign-up confirmation, change, cancellation, reminder | `User.locale` of the account with that address, `Signup.locale`, the default of the chapter |
| Daily summary | `User.locale` of the account with the contact's address, the default of the chapter |
| Login link | The page it was requested from |
| Invitation, password link, notices about an account | `User.locale`, the default of the chapter |
| Excel, Signal and calendar downloads | The parameter `locale` in the link; German without it |

- `User.locale` starts with the language of the page where a volunteer creates the account. After that, only the
  choice on "Mein Konto" changes it. For invited people it is empty until they choose.
- `Signup.locale` is the language of the page used to sign up.
- Empty means "never chosen". Rows from before the translation stay empty and follow the default of the chapter.
- The Excel import accepts column names, categories and districts in both languages, whatever the page shows.
- The texts of the campaign hero belong to the theme. A language without a translation shows the German ones.

## Adding things

- **A text:** the same key in `messages/en.json` and `messages/de.json`. English defines the keys, so a missing German
  text is a compile error, and `src/__tests__/i18n/messages.test.ts` compares keys and placeholders.
- **A paragraph on a legal page:** in both components. The German text is the binding one.
- **A consent text:** a new version, never a change to one that was live. See [login.md](login.md).
- **A district type:** a new value of `districtType` with its messages. It isn't free text, because free text can't be
  translated or put into correct grammar.
- **English style:** American spelling, but "cancelled", "Wednesday, 9 December 2026" and 24-hour times. Dates in Excel
  files are `2026-04-15`, which nobody can read as month first.

## Why it works this way

- **next-intl with ICU messages in JSON:** the same files serve components, routes, emails and cron jobs. ICU handles
  plurals and grammar inside the message, and translation tools and other libraries can read the files, so the texts
  survive a change of framework. TypeScript objects per language would need their own interpolation and plurals.
- **The language is in the address,** so a link can be shared in a language. "Link teilen" copies the address without
  it, so that recipients get their own.
- **`src/proxy.ts` redirects, not the middleware of next-intl.** That one doesn't know the saved language, the default
  of the chapter or the rule for embeds. Its own cookie is off: opening someone else's link must not change a setting.
- **Redirects are temporary and not cached,** because the target depends on the visitor.
- **Embeds ignore the visitor's language.** Otherwise a German website could show an English form.
- **The choice is on "Mein Konto", not in the header,** because it is rarely needed. Both languages are always visible
  instead of hidden in a menu, which is easier for older people. The flags are SVG files, because Windows doesn't show
  flag emojis.
- **Dates are not formatted by next-intl,** which writes "Wednesday 9 December" with or without the comma, depending on
  the version of the server or browser. date-fns writes the short weekday in exports: "Mi." instead of "Mi", as the
  German Signal text always had it.
- **Downloads never guess the language.** Links in emails sent before the translation have no parameter and are German.
- **The language of an email is looked up after the response,** so neither text nor timing shows whether an address has
  an account.
- **Consent texts are in the code, not in the message files.** Message files are meant to be edited, and a wording
  somebody agreed to must stay. English has its own version, so `User.consentVersion` says which text it was.
- **The legal pages are components, not messages,** so that each reads as one text.
