# 2. Dependencies

**Intent:** Every package brings its own conditions, mostly unnoticed and several levels down. This set finds the few that don't fit an app under the EUPL, before another chapter builds on it.

## Overview

- [ ] What does the inventory say per class? Has each package that isn't permissive been looked at one by one?
- [ ] For each of those, does the license file in the package confirm the field, also in the version that is installed? Projects change their license between versions.
- [ ] Which packages state no license or a text of their own? What does it say?
- [ ] Do the `overrides` in `package.json` bring in versions with other terms than the package expects?

## Fit with the EUPL

- [ ] Does any package forbid certain uses, users or fields, or demand things the EUPL doesn't, such as liability or arbitration? The EUPL allows no extra conditions on the work (Art. 5). What follows for a chapter that wants to pass the app on?
- [ ] Is any copyleft license in delivered code missing in the appendix of the EUPL, or listed there only in another version?
- [ ] Does a package with strong copyleft become part of the app, or is it a program that is only started? Would the combination have to be passed on under its license, and is that wanted?
- [ ] Are files of packages with copyleft per file (MPL, LGPL, EPL) used unchanged? If one is patched, where is the changed source?
- [ ] Where a package offers a choice, which license has the project chosen, and where is that written down?

## Where it comes from and goes to

- [ ] Which direct dependency brings in each critical package, and is the feature that needs it used at all?
- [ ] Does it end up in the browser, in the image, or only on the machine of a developer? Take the answer from checklist 03, not from the section in `package.json`.
- [ ] Do tools for building leave parts of themselves in the result: CSS framework, bundler helpers, generated clients, icons?

## Staying that way

- [ ] When a dependency is added or updated, does anyone or anything look at its license? `.github/dependabot.yml` groups updates, so a change of license arrives among many others.
- [ ] Would a small test over `package-lock.json` with a list of accepted licenses be enough to notice? Is there one already?
- [ ] Have earlier decisions to accept a package been written down with a reason, and does the reason still hold?
