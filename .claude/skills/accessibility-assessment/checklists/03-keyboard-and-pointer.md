# 3. Keyboard and pointer

**Intent:** Everything that works with a mouse must work without one, and must be hittable with a trembling hand or a thumb. Nobody may get stuck or lose track of where they are.

## Reach

- [ ] Can every action be triggered with Tab, Enter and Space? Pay attention to elements that are built rather than native: the selection of an action card, checkboxes whose native input is hidden, chips, the upload area of the Excel import
- [ ] Where a whole card reacts to a click, is there exactly one control in it for the keyboard, and does it do the same?
- [ ] Is a control that can't be used (action is full) reachable, and does it say so instead of doing nothing?
- [ ] Is anything focusable while it is out of sight, for example the selection bar before something is selected, the closed menu, a closed filter?

## Order and visibility

- [ ] Does the focus follow the reading order, on narrow screens too, where rows are reversed or stacked?
- [ ] Is it always clear where the focus is? Check controls that remove the outline or that are visually hidden and drawn by a neighbor
- [ ] Can the focused element disappear under something that sticks: header, filter bar, selection bar, the bar of a test environment, notifications?
- [ ] How many key presses does it take to get past the header and the navigation, on each page again? Is there a shortcut?

## No dead ends

- [ ] Can the mobile menu, dialogs, the map and its popups be left with the keyboard, and is the focus back in a sensible place afterwards?
- [ ] Does the mobile menu keep the focus in itself while it covers the page, and does Escape close it?

## Hitting and moving

- [ ] Are targets at least 24 by 24 px with room around them, and the ones volunteers use on a phone closer to 44? Look at district numbers in the filter, the cross that removes an action, links in running text
- [ ] Does anything need two fingers, dragging or hovering, and is there another way to do it? Information in a `title` attribute counts as hovering
- [ ] Is a misplaced click harmless? Actions with consequences (cancel, delete, unsubscribe) should ask back and keep a distance from harmless ones
- [ ] Do moving parts respect the setting for reduced motion?
