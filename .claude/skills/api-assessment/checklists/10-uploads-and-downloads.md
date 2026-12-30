# 10. Uploads and downloads

**Intent:** a file must arrive complete, open in the program people really use, and never cause a silent loss of rows.

## Excel import

- [ ] Preview and import read the file separately. Can the result differ from what the person confirmed, because time passed or somebody else added actions?
- [ ] Is every row accounted for: imported, refused with a reason, or skipped with a hint? Follow empty rows, hidden sheets, additional columns, formulas, dates as text and as numbers.
- [ ] Import fails halfway: which actions exist then, does the person learn it, and is a second attempt safe?
- [ ] Do the refusals before parsing (size, type, broken file, too many rows) each lead to a message that helps?
- [ ] Do the current template, older templates and files in the other language all work? Is the template generated from the same definitions as the parser?
- [ ] Can what the app exports be imported again? If not, does somebody try it, and what happens?

## Downloads

- [ ] Content type, file name and extension: right for every download, also with umlauts in a name and on a phone?
- [ ] Error instead of a file (session over, too many requests): what does someone see who clicked a plain link? A page of JSON?
- [ ] Does the export contain exactly the filters and the language of the page it was started from? Compare the parameters with the list on the page, including the edges "today" and "this week".
- [ ] Text that starts with `=`, `+`, `-` or `@` in an Excel cell: is it stored as text?
- [ ] The text for Signal: does it stay correct with special characters, long descriptions and many actions?
- [ ] Is caching decided on purpose for each download, especially for those with personal data?

## Calendar

- [ ] Is the file valid for the common programs: line length, escaping, times across the change to daylight saving time, an end after midnight?
- [ ] Does the public file have only public details, and the one in the email the contact person's?
