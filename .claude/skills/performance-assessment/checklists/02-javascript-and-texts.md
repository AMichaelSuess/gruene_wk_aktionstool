# 2. JavaScript and texts

**Intent:** a volunteer's phone should only load and run what the public pages need, not the tools of the internal area or another language.

- [ ] How much compressed JavaScript does each public page load before it can be used? How much of it is the framework, how much ours, how much libraries? Compare with the internal area.
- [ ] Is there an amount the team wants to stay below? If not, suggest one from the measured values and the target network.
- [ ] Does anything end up in the browser that belongs on the server? Search the built files for traces of ExcelJS, Prisma, bcrypt, the email templates and the validation library, and explain each hit.
- [ ] Is the map with Leaflet really loaded only when it's opened, script and styles? Does the button give a sign of life meanwhile?
- [ ] Which parts of the public pages are needed only after an action by the person (dialogs, notices, calendar menu), and is any of them big enough to load later?
- [ ] Texts: does each area get only its sections and one language? Which sections reach the public pages without being used there, such as errors and validation rules of the internal area?
- [ ] Are the texts sent once per visit or again with every page?
- [ ] Is `"use client"` set where nothing interactive happens, so that static content such as legal texts is also sent as script?
- [ ] Do imports that load whole libraries come in through new code, although ESLint forbids the known ones?
- [ ] Are there two versions of a library, or two libraries for the same purpose, in the built files?
- [ ] Are scripts for old browsers included that the supported browsers don't need? Which browsers are supported, and does that fit the phones of the audience?
