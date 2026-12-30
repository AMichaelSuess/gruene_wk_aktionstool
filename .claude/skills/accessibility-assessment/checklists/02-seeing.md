# 2. Seeing

**Intent:** Information must reach people whose sight is weak, who don't distinguish colors, or who stand in the sun with a phone. Nothing important may depend on faint text or on a color alone.

Do every calculation for both themes in `src/app/globals.css`. The shared grays there are the same in each theme but sit on different backgrounds.

## Contrast of text

- [ ] Does all text that carries information reach 4.5:1 (3:1 from 24 px, or from 18.66 px bold)? Look at hints next to labels, "required" marks, loading texts, texts with an opacity such as `text-ink/60` or `text-white/50`, and the footer
- [ ] White text on filled areas: badges, chips, buttons in every state, bars. Which pairs of `--t-*` tokens are used as text and background, and which of them were never calculated?
- [ ] Are the light accents used only as the rule in `docs/design/theming.md` allows?
- [ ] Placeholders: is there information in them that is found nowhere else?

## Contrast of everything else

- [ ] Can the borders of fields, checkboxes and chips, and the difference between selected and not selected, be made out at 3:1?
- [ ] Is the focus outline visible on each surface it appears on, including header, footer, selection bar and the buttons inside of them (`focus-chrome`, `focus-bar`)?
- [ ] Bars in the statistics: does each one also have its number as text?

## More than color

- [ ] Is every state also there as a word or a shape: selected, full, cancelled, changed, wrong, required, deactivated, draft and archived?
- [ ] When a card is dimmed because the action is full, can its text still be read? Reading it is still useful

## Images and signs

- [ ] Do logos and flags have a fitting text alternative, or an empty one if the name stands next to them?
- [ ] Emojis in front of date, time, place and contact: what does a screen reader make of them, and does the line still make sense if it skips them?
- [ ] Arrows and crosses in labels: are they read out as part of the name?

## The person's own settings

- [ ] Do larger default fonts in the browser enlarge the whole page, or only parts of it?
- [ ] Do forced colors (Windows high contrast) leave borders, checkmarks and selected states visible where they are drawn with backgrounds and shadows?
- [ ] The app is always light, by decision (`color-scheme` in `globals.css`). Does it stay readable in browsers and mail programs that darken pages themselves?
