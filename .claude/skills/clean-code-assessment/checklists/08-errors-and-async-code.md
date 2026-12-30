# 8. Errors and async code

**Intent:** An error that nobody sees is a signup that was lost, an email that never came, or a volunteer who thinks everything is fine. Every failure should end with somebody who can do something about it.

## Swallowed

- [ ] Go through the places that catch without looking at the error. For each: what can fail there, who should know, and do they? A silent fallback is fine if nobody misses anything and the comment says so.
- [ ] On pages: does the person see that loading or saving failed, and can they try again? Look for requests whose failure looks like an empty list, or leaves a button spinning.
- [ ] `sendEmail()` never throws, it returns `false` and logs. Which callers ignore the result, and is that right each time, above all when they mark something as sent or tell the person to look into their inbox?
- [ ] Does work in `after()` handle its errors itself, and does every promise without `await` do so?

## Told apart

- [ ] Do `try` blocks cover only what they are meant for, or would a programming mistake end up as "not found" or "already exists"?
- [ ] How are database errors recognized: by code, by text, by type? Are the functions in `src/lib/prisma-errors.ts` used wherever they fit?
- [ ] Can one tell from the log which operation failed, for which chapter and for which row, without personal data? Does everything unexpected go through `logServerError()`?
- [ ] Is a problem in the input told apart from a problem of the server in every handler, including broken JSON?

## Half done

- [ ] Where a loop works through many people or actions, what happens to the rest after one failure? Does the result say how many failed?
- [ ] Where several steps change something, what is left behind if the third one fails? Is the order chosen so that repeating is harmless?

## Waiting

- [ ] Are requests that don't depend on each other started together, and those that do in sequence? Is `Promise.all` used where one failure should not lose the others?
- [ ] On pages: can an older answer overwrite a newer one when a filter or an address changes quickly? What happens to a request when the page is left?
- [ ] Do `await` and `.then()` alternate within one function without a reason?
- [ ] Are timers, listeners and observers removed again?
