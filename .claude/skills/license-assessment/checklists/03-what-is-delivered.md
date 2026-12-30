# 3. What is delivered

**Intent:** Almost every open-source license asks for one small thing: keep the notice with the copy. Bundlers and slim images drop exactly these files. This set compares what others really receive with what the licenses say has to come along.

## The two deliveries

- [ ] What does a browser receive? Look into `static` in the folder of an existing build (`.next`, or `.next-e2e` after the end-to-end tests), plus everything in `public/`. Which packages are in there?
- [ ] What does the image contain? Follow the `COPY` lines of the second stage in the `Dockerfile`: the standalone server with its own `node_modules`, the packages of the Prisma CLI, the bundled scripts, `public/`, and below them the base image with its operating system.
- [ ] Who gets the image: only the server of the operator, or also a public registry or other organizations? The duties for the programs of the operating system depend on that.

## Notices

- [ ] Are copyright notices and license texts of the packages kept in each of the two? Count the license files in `standalone/node_modules` of the build, and search the browser files for notices.
- [ ] If they are missing, is there another place where recipients find them, such as a page or a file with all notices? Would it be up to date after the next update?
- [ ] Do packages with an Apache license have a `NOTICE` file, and does it come along?
- [ ] Is the project's own license in the image? Compare with `.dockerignore` and the `COPY` lines.
- [ ] Is there a hint in the image to the source of exactly this version?

## Special parts

- [ ] Native libraries: which ones are in the image, for example for processing pictures or for the database client? For those under the LGPL, are license and source of the library named, and could someone replace it?
- [ ] Are parts delivered that the app never uses? Leaving them out can be the simplest answer to a question about their license.
- [ ] Do the emails and generated Excel files contain foreign content, such as pictures or fonts?
