# 7. Small screens and large text

**Intent:** Most volunteers come with a phone, some with a large font or a zoomed browser. Nothing may be cut off, overlap or need sideways scrolling, in either language and in either theme.

320 px of width equals 400% zoom on a common laptop, so one check covers both.

- [ ] Which pages does `e2e/widths.spec.ts` measure, and which are checked elsewhere or not at all? Compare with the inventory: public pages, login pages, embedded form, legal pages, platform pages
- [ ] In which theme do those checks run? Emerald has wider letters and other borders. What happens to long words and headlines there?
- [ ] What do they not see: text that is cut off with an ellipsis, elements on top of each other, content behind a sticky bar?
- [ ] With 200% text size and unchanged width (a setting of phones), do fixed heights cut anything off? Candidates are the header row, chips with a fixed size, badges, the bar of test environments
- [ ] How much of a small or landscape screen is left for content when header, open filter, selection bar and keyboard are all there?
- [ ] Do long names hold: a chapter with a long name in the header, a long action title, many teams on one action, an email address in a narrow column?
- [ ] Can people zoom with two fingers on every page, with nothing in the viewport settings against it, and does the map leave the zoom of the page alone?
- [ ] Does every function that exists on a wide screen exist on a narrow one, or is there a pointer to where it went?
- [ ] Do bars at the bottom keep clear of the gesture area of current phones?
- [ ] Do pages survive greater line, word and letter spacing set by the reader (WCAG 1.4.12)?
