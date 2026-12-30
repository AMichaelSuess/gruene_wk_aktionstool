# 4. Structure and names

**Intent:** Somebody who hears the page needs its outline and the name of everything they can operate. What sighted people grasp from size and position has to be in the markup.

The trees in `e2e/golden/` answer much of this. Confirm in the component before you write a finding, because a recording shows one state of the page.

## Outline

- [ ] Does every page have a title in the browser tab that says which page it is, not only which app?
- [ ] One main heading per page, and no gaps in the levels below it? Look at pages whose text only looks like a heading, at pages with several states (unsubscribe, login, result of a signup), and at the page inside the iframe
- [ ] Are header, navigation, content and footer landmarks, in all four layouts? If there are two navigations, can they be told apart?
- [ ] Is a list of actions, people or teams marked up as something that can be counted and skipped (list, table with header cells, headings)?
- [ ] Tables that turn into cards on narrow screens: do the values keep their labels, and is the hidden variant hidden from everyone?

## Names

- [ ] Does each control say what it does and to what, when heard on its own? Compare buttons that repeat per row, icons without text, and the checkbox of each action
- [ ] Do dialogs announce their title when they open?
- [ ] Does the accessible name contain the words that are visible, so that voice control works? `aria-label` replaces the visible text completely
- [ ] Are IDs unique where a component derives them from the label (`Input.tsx`, `Select.tsx`, `Textarea.tsx`), even if two fields on a page have the same label?

## States

- [ ] Is it announced which navigation entry is the current page, whether the menu is open, which view (list or map) is active, and which filters are set?
- [ ] For each hand-built widget: does it have the role, the states and the keys that people expect of that role? Would a native element do the job?
- [ ] Is there any ARIA that contradicts what is visible, or that points to an ID that doesn't exist?
- [ ] Is anything hidden with `aria-hidden` that can still be focused or that carries information?
