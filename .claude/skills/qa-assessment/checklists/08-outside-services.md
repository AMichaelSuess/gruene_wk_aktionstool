# 8. Mail, maps and files

**Intent:** The app depends on services and formats it doesn't control. Tests must not call them, but the app has to survive when they are slow, down or different from yesterday.

## Mail server

- [ ] Is a refused, delayed or broken connection tested up to its consequence: what is logged, what the person sees, whether a job tries again or sends twice?
- [ ] Do jobs that send many emails have a test for a failure in the middle, and for one chapter failing while the others go on?
- [ ] The tests replace nodemailer, and in the browser tests a sink takes the mail. Does anything check the finished message: sender, reply address, text version, attachment, special characters, language?
- [ ] Who notices that emails arrive broken or in the spam folder, since no test can?

## Address search and map

- [ ] Nominatim: are no result, several results, an error status, an answer in another shape, a timeout and the queue of one request per second tested, or only the good case?
- [ ] Does saving an action work without the search, and is that tested for the import with many rows too?
- [ ] Is it certain that no test contacts the real service, whatever the machine's `.env` says? What would happen if a new call to an outside address were added?

## Calendar and links

- [ ] Are calendar files checked against the standard or a second reader, or only against our own recording? Long lines, umlauts, line breaks, changes and cancellations of the same entry
- [ ] Links to Google Calendar and the phone's share menu follow rules set by others. How would the team learn that one of them has changed?

## Excel

- [ ] Do the tests for the import use files as people make them: saved by LibreOffice or an old Excel, with extra columns, empty rows, formulas, dates as text, a renamed sheet? Or only files written by the library that also reads them?
- [ ] Is there a test that an exported file or the template can be read back in?
- [ ] Files that aren't Excel, are too large or are damaged: is the message tested, not only the refusal?
