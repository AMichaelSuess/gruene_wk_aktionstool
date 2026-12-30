---
name: license-assessment
description: Assess whether the project keeps to its own license (EUPL-1.2), to the rights of its original author, and to the licenses of dependencies, fonts, images and map data. Use before a release to a new chapter or operator, after adding dependencies or assets, before publishing an image, or for a regular review.
---

# License assessment

**The question:** may this app be passed on and run for others the way it is, and does everyone whose work is in it get what their license asks for?

The project is a fork under the EUPL-1.2, a copyleft license that also covers use over a network. So the usual worry is turned around: open-source dependencies with copyleft don't endanger a secret, because there is none. What can go wrong is this:

- The terms of a part contradict the EUPL, for example because they limit who may use it or for what.
- The app is offered to people without the source code, notices or credits they have a right to.
- Something in the repository was never free: a typeface, a photo, a logo.

Read `docs/assessments/method.md` first. It applies in full. This is a technical review, not legal advice: how far copyleft reaches is disputed, so describe the facts and leave the reading to a lawyer where it matters.

## Borders

- Known vulnerabilities, abandoned packages and the supply chain: `security-assessment`
- Whether a dependency is worth its weight or duplicates another: `architecture-assessment` and `performance-assessment`
- What map servers and font servers learn about visitors: `privacy-assessment`

## Where to look

- The project's own terms: the file `license`, "License and origin" in `README.md`, the credits in the footer (`src/app/[locale]/(public)/layout.tsx`)
- Dependencies: `package.json` (with `overrides`) and `package-lock.json`
- What is delivered: `Dockerfile`, `.dockerignore`, `next.config.ts`
- Assets: `public/`, with the reasons for fonts and pictures in `docs/design/`
- Map data: `src/lib/map-config.ts`, `src/lib/geocoding.ts`, `src/components/ActionMap.tsx`

## Inventory

Run this at the root of the repository, after `npm ci`. It only reads files and needs no extra tool. It lists every license, and names each package whose license isn't a simple permissive one.

```bash
node --input-type=module <<'EOF'
import { readFileSync } from "node:fs";
const { packages } = JSON.parse(readFileSync("package-lock.json", "utf8"));
const permissive = /^(MIT|MIT-0|ISC|0BSD|Apache-2\.0|BSD-2-Clause|BSD-3-Clause)$/;
const counts = {}, review = new Set();
for (const [path, entry] of Object.entries(packages)) {
  if (!path) continue; // the project itself
  let license = entry.license;
  try {
    // What is installed counts, the lockfile is only a copy of it
    const own = JSON.parse(readFileSync(`${path}/package.json`, "utf8"));
    license = own.license ?? own.licenses ?? license;
  } catch {} // for another platform, not installed here
  license = typeof license === "string" ? license : JSON.stringify(license) ?? "NONE";
  const use = entry.dev ? "development" : "delivered";
  (counts[license] ??= { delivered: 0, development: 0 })[use]++;
  if (!permissive.test(license)) review.add(`${use}\t${license}\t${path.split("node_modules/").at(-1)}@${entry.version}`);
}
console.table(counts);
console.log([...review].sort().join("\n"));
EOF
```

"delivered" is an upper limit: the lockfile marks what is not only for development. What really gets to others is less, and checklist 03 finds it out. Packages for other platforms are counted, too. The reverse also happens: a development tool can write its own code into the result, like the CSS framework.

```bash
npm explain <package>                      # who needs it
ls node_modules/<package>                  # then read its license file; the field can be wrong
npm query '#prisma, #prisma *' | node -e 'for (const p of JSON.parse(require("fs").readFileSync(0))) console.log(p.license, p.name)' | sort   # the Prisma CLI in the image, chosen as in the Dockerfile
git ls-files public                        # assets
git log --format='%h %ad %an %s' --date=short -- <file>   # where an asset came from
```

## Classes

| Class | Examples | Meaning here |
|---|---|---|
| Permissive | MIT, ISC, BSD, Apache-2.0, 0BSD | Fine, as long as notices are kept |
| Listed in the appendix of the EUPL | GPL-2.0 and -3.0, AGPL-3.0, LGPL, MPL-2.0, EPL-1.0 | Can be combined, but may put a derived work under other terms. Compare the exact version with the appendix |
| Copyleft that is not listed | other versions of the above, CC BY-SA for code | Look at how closely it is connected with the app, and ask if unsure |
| Limits on use or users | "ethical" and "source-available" licenses, SSPL, non-commercial terms | Not open source by the common definition. May clash with the ban on extra conditions in Art. 5 of the EUPL |
| Data, fonts, media | ODbL, OFL-1.1, CC BY | Own rules, see checklist 04 |
| Nothing or unclear | no license, "see file", commercial | No permission until one is found |

For "A OR B", choose one and note the choice. For "A AND B", all count.

## Severity

| Level | Examples in this domain |
|---|---|
| CRITICAL | The app is distributed with something whose owner has forbidden it, or the right to use the original has ended because its terms were broken and not cured |
| HIGH | No right found for something that is delivered to visitors or in a public repository. Terms of a delivered dependency contradict the EUPL. Chapters or users can't get the source of the running version |
| MEDIUM | Missing license texts or notices in what is delivered. Unclear origin of a visible asset. Copyleft dependency whose effect nobody has looked at |
| LOW | The same for tools that are only used in development. Unused files with foreign rights. Incomplete metadata |
| INFO | A choice between two licenses, a permission that was found |

## Checklists

1. [Own license and origin](checklists/01-own-license-and-origin.md)
2. [Dependencies](checklists/02-dependencies.md)
3. [What is delivered](checklists/03-what-is-delivered.md)
4. [Fonts, logos, pictures and map data](checklists/04-fonts-logos-pictures-and-map-data.md)

## The report

`docs/assessments/dependencies/license-assessment-YYYY-MM-DD.md`, with these additions to the common structure:

- After the verdict, a table with the number of packages per class, for delivered and development.
- For a finding about a package, "Location" names the direct dependency that brings it in and whether it reaches the browser, the image or only the developer. Check the license of a suggested replacement before suggesting it, and count what a change costs: for a small team, a clear "accepted, because" can be the better fix.
- Permissions that exist only outside of the repository (a mail from the agency, the terms of the party for its design) are `[UNVERIFIED]`, with the person who can confirm them by role, not by name.
- The appendix lists every package that isn't permissive, every font and every picture with its origin. Permissive packages only as numbers.
