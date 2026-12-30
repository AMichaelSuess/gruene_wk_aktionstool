# 9. Two languages

**Intent:** English readers get the same app, not a reduced one, and nobody gets a mix. The rules and their reasons are in `docs/implementation/languages.md`; this set checks whether reality follows them.

## Completeness

- [ ] The tests guarantee the same keys and placeholders in both message files. Is anything the same text in both, is anything in the wrong language, and does each translation say the same as its counterpart?
- [ ] Which texts reach people without going through the message files, and does each exist in both languages: legal pages, consent, campaign texts of a theme, texts from the settings of a chapter, page titles, file names, sheet names and column headers, subject lines, calendar entries?
- [ ] Texts typed by experts aren't translated, on purpose. Does an English reader understand that this is why a title is German? Is foreign text marked with its language, so that a screen reader pronounces it correctly?
- [ ] Do messages from libraries and the browser follow the language of the page: map controls, notifications, field errors, date pickers?
- [ ] Is the guide for experts available to an expert who uses the app in English?

## Finding and keeping the language

- [ ] How does a visitor without an account get from a German page to the English one? The choice is on "Mein Konto" on purpose; does the reasoning cover people who have no account and whose browser is set to the other language?
- [ ] Follow the language through a chain: English page, signup, confirmation, change of the action, reminder, unsubscribe page, calendar file. Does it break anywhere?
- [ ] Does `lang` match the text on every page and in every email, in the embedded form as well?

## Grammar and formats

- [ ] Plurals and grammatical cases: zero, one and many of everything that is counted; district types and chapter names inside sentences, in both languages
- [ ] Is any sentence put together from pieces in the code that a translator couldn't reorder?
- [ ] Do all dates and times that people see go through `src/lib/dates.ts`, or through the documented exceptions for the exports? Is a date unmistakable for readers used to another order?
- [ ] Times are times in Berlin. Do they stay correct for someone whose device is set to another time zone, and in calendar entries around the change of the clocks?

## Texts that bind

- [ ] Do the English versions of the privacy policy and the imprint say that the German one counts, and lead to it?
- [ ] Do both versions of the current consent text ask for exactly the same thing? A change needs a new version in each language
- [ ] Do the sections about accounts match what an account stores today, in both languages?
