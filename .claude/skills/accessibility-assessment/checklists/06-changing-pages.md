# 6. Pages that change

**Intent:** The pages load their data afterwards and swap whole sections without a reload. Whoever can't see that needs to be told, and the focus must not vanish with the part that was replaced.

## From page to page

- [ ] After following a link within the app, is the new page announced, and where does the focus start? Check whether titles differ between pages, since the announcement usually uses them
- [ ] When a form is replaced by its result (signup, login step "check your email", unsubscribe, embedded form), where is the focus afterwards, and is the result heard?
- [ ] Does the back button lead where people expect, with filters and selection still in place?

## Messages

- [ ] Loading: is there a text, does a screen reader get it, and does anything tell the person that the content has arrived?
- [ ] When a filter changes the list, does anyone who doesn't see the list learn how many actions are left?
- [ ] Notifications (`Toaster.tsx`): are they announced, do they stay long enough to be read slowly, and can they be reached and closed with the keyboard? Is anything said only there that people need later?
- [ ] Is the urgent kind of announcement (`role="alert"`) kept for errors, and the quiet kind used for good news?
- [ ] Does a button that is busy say so, beyond a spinner and a grayed-out look, and does it keep the focus?

## Dialogs

- [ ] Where does the focus go when a dialog opens, and does it return to the button that opened it? What if that button is gone because the row was deleted?
- [ ] Does Escape close the dialog without losing entries the person would miss?

## Time

- [ ] Links from emails expire after 15 minutes, a day or a week, depending on the kind (`src/lib/login-link-config.ts`). Is the time stated where it matters, is it enough for someone who reads slowly or shares a mailbox, and is a new link one step away?
- [ ] What happens to a half-filled form in the internal area when the session ends? Does the person learn why, and is the text lost?
- [ ] What does someone see who has kept a page open over a release, or whose connection breaks in the middle?
