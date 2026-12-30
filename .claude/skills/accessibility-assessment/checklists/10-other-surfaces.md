# 10. Map, embedded form, emails, downloads

**Intent:** Some people never see the ordinary pages: they sign up on the website of the chapter, read the email in a program we don't control, or open a file. These surfaces have their own barriers and are easily forgotten.

## Map

- [ ] Does the list offer everything the map offers, including where an action takes place? Is it the default?
- [ ] Actions without coordinates don't appear on the map. Does the map say that some are missing?
- [ ] Can markers be told apart by keyboard and screen reader, or do they all have the same name? Can the popup be opened, read, used and closed without a mouse?
- [ ] After "sign up" in a popup, is it noticeable that something was selected?
- [ ] Is the hint about two fingers also there for people who can't see it or can't do it? Are the zoom buttons usable instead?
- [ ] What is left of the page if the tiles don't load?

## Embedded form

- [ ] Does the code in `docs/embedding.md` give the frame a title that names its content?
- [ ] What does the frame do on a website without the script that adjusts its height: does it scroll, or cut off the button?
- [ ] After sending, or with errors, is the relevant part of the frame visible on the surrounding page, and is the result announced?
- [ ] Is there a way to the full app for someone who can't use the form in the frame?
- [ ] Does the form fit into a website whose language, font size and colors differ from ours?

## Emails

- [ ] Is the text version complete, in a sensible order, and usable by itself, with addresses written out? `src/lib/plaintext.ts` builds it from the HTML
- [ ] With images blocked, styles removed or the program in dark mode, can everything still be read? Which colors rely on a `style` element that some programs drop?
- [ ] Do the texts hold at large font sizes on a phone, with the button still recognizable?
- [ ] Is it clear at first sight from whom the mail is, what it is about and whether something has to be done? People have learned to distrust links in emails, and rightly
- [ ] In a mail about a changed action, can old and new values be told apart without color and strikethrough?
- [ ] Do headings, language attribute and layout tables make sense when read aloud, in both themes? The recorded emails show one theme only if nobody has added the other

## Downloads

- [ ] Excel files: header row, readable column widths, dates that sort, no meaning in color alone. Does the import template explain itself?
- [ ] Is the text for Signal readable when read aloud, and in a narrow chat window?
- [ ] Do calendar files work in the usual programs, and do both ways offered (file, Google) say what will happen when they are tapped?
