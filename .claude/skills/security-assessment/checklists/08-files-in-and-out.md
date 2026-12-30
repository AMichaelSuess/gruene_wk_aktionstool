# 8. Excel and other files

**Intent:** The import parses a complicated format from outside, and the exports are the quickest way to carry off all volunteers at once. Neither a crafted file nor a crafted name may do damage on the server or on the computer of the person who opens the export.

## Import

- [ ] Are size, unpacked size, rows and columns limited before the expensive work begins? The check of the unpacked size reads numbers from the file itself: what if they lie?
- [ ] How does `parseExcelFile()` react to a damaged file, formulas, links to other files, huge cells, hidden sheets or thousands of formats? How long can one upload occupy the server?
- [ ] Which ways through ExcelJS and its packages does an uploaded file reach? `docs/deployment/image-maintenance.md` lists accepted advisories with a reason: is it still true for the installed version?
- [ ] Do imported rows pass the same rules as the form, including teams, districts and contact addresses?
- [ ] An imported action names a contact who will receive the daily summary with the data of the volunteers. Can somebody have that sent to an address of their choice, and would anybody notice?
- [ ] Is the uploaded file gone after the request?

## Exports

- [ ] Could a name or address typed by a stranger act as a formula or link in Excel, LibreOffice or after saving as CSV? Look at how `src/lib/excel.ts` writes cells, not only at what they contain.
- [ ] Can text with line breaks change the meaning of the text export for Signal?
- [ ] Does each export contain only actions the person may see, for every combination of filters, and the same after losing a team?
- [ ] Is every export of personal data in the audit log, with who, what and how many?
- [ ] Can an export be started by a link on another website, and is it kept out of shared caches?

## Calendar files

- [ ] Are title, place, description and contact escaped for the format in `src/lib/calendar.ts`, so that nobody can add lines or a second event?
- [ ] Do the public calendar routes contain less than the file in the confirmation email, and is the difference intended?
- [ ] Are file names in headers built from fixed or cleaned text?
