/**
 * Privacy policy on accounts (src/app/[locale]/(public)/privacy/account-sections.tsx):
 * the page shows all its parts, and the text is recorded in
 * src/__tests__/golden/privacy/, readable without starting the app.
 */
import { readFileSync } from "fs";
import path from "path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, expect, it } from "vitest";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "../golden/pinned-env";

const PARTS = ["AccountSections", "AccountRetention", "AccountCookies"] as const;

afterAll(unpinEnv);

it("the privacy page shows every part of the text on accounts", () => {
  const privacyPage = readFileSync(path.join(process.cwd(), "src/app/[locale]/(public)/privacy/page.tsx"), "utf8");
  for (const part of PARTS) expect(privacyPage).toMatch(new RegExp(`<${part}[^>]* />`));
});

it(
  "text golden master",
  async () => {
    const sections = await importPinned(() => import("@/app/[locale]/(public)/privacy/account-sections"));
    const text = PARTS.map((part) =>
      renderToStaticMarkup(createElement(sections[part], { contactEmail: BERLIN_MITTE.contactEmail }))
        .replace(/<li>/g, "- ")
        .replace(/<h2[^>]*>/g, "\n## ")
        .replace(/<\/(h2|p|li|ul)>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .trim()
    ).join("\n\n---\n\n");
    await expect(text + "\n").toMatchFileSnapshot("../golden/privacy/account-sections.txt");
  },
  IMPORT_TIMEOUT
);
