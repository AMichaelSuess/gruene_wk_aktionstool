/**
 * Legal pages (src/app/[locale]/(public)/privacy and /imprint): both languages
 * have the same structure, the privacy policy shows every part about accounts,
 * and the text is recorded in src/__tests__/golden/privacy/, readable without
 * starting the app. The complete German pages are recorded in e2e/golden/.
 */
import { readFileSync } from "fs";
import path from "path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import { LOCALES } from "@/i18n/locales";
import type { PLATFORM as PlatformOfApp } from "@/lib/platform-config";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "../golden/pinned-env";

// Needs the Next.js bundler; only the text counts here
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));

const PARTS = ["AccountSections", "AccountRetention", "AccountCookies"] as const;

const PLATFORM: Omit<typeof PlatformOfApp, "operator"> = {
  hostingProvider: "Hosting GmbH",
  hostingAddress: "Serverweg 1, 12345 Berlin",
  hostingLocation: "Berlin",
  hostingPrivacyUrl: "https://hosting.example/privacy",
  backupProvider: "Backup GmbH",
  backupAddress: "Kopienweg 3, 12345 Berlin",
  backupLocation: "Berlin",
  backupPrivacyUrl: "https://backup.example/privacy",
  emailProvider: "Mail eG",
  emailProviderPrivacyUrl: "https://mail.example/privacy",
  mapTileProviderPrivacyUrl: "https://tiles.example/privacy",
};

const OPERATOR = { name: "Operator e. V.", address: "Betriebsweg 2, 04107 Leipzig" };

const loadPages = {
  de: async () => ({
    ...(await import("@/app/[locale]/(public)/privacy/account-sections-de")),
    PrivacyPolicy: (await import("@/app/[locale]/(public)/privacy/privacy-policy-de")).default,
    Imprint: (await import("@/app/[locale]/(public)/imprint/imprint-de")).default,
  }),
  en: async () => ({
    ...(await import("@/app/[locale]/(public)/privacy/account-sections-en")),
    PrivacyPolicy: (await import("@/app/[locale]/(public)/privacy/privacy-policy-en")).default,
    Imprint: (await import("@/app/[locale]/(public)/imprint/imprint-en")).default,
  }),
};

function textOf(element: ReactElement): string {
  return renderToStaticMarkup(element)
    .replace(/<li>/g, "- ")
    .replace(/<h1[^>]*>/g, "# ")
    .replace(/<h2[^>]*>/g, "\n## ")
    .replace(/<br\/>/g, "\n")
    .replace(/<\/(h1|h2|p|li|ul)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .trim();
}

afterAll(unpinEnv);

describe.each(LOCALES)("%s", (locale) => {
  it("the privacy policy shows every part of the text on accounts", () => {
    const file = path.join(process.cwd(), `src/app/[locale]/(public)/privacy/privacy-policy-${locale}.tsx`);
    const policy = readFileSync(file, "utf8");
    for (const part of PARTS) expect(policy).toMatch(new RegExp(`<${part}[^>]* />`));
  });

  it(
    "text golden masters",
    async () => {
      const pages = await importPinned(loadPages[locale]);
      const suffix = locale === "de" ? "" : `.${locale}`;
      const accounts = PARTS.map((part) => textOf(createElement(pages[part], { contactEmail: BERLIN_MITTE.contactEmail })));
      await expect(accounts.join("\n\n---\n\n") + "\n").toMatchFileSnapshot(`../golden/privacy/account-sections${suffix}.txt`);
      if (locale === "de") return;

      const policy = createElement(pages.PrivacyPolicy, { chapter: BERLIN_MITTE, platform: PLATFORM, operator: null, date: "December 2026" });
      await expect(textOf(policy) + "\n").toMatchFileSnapshot(`../golden/privacy/privacy-policy${suffix}.txt`);
      const imprint = createElement(pages.Imprint, { chapter: BERLIN_MITTE });
      await expect(textOf(imprint) + "\n").toMatchFileSnapshot(`../golden/privacy/imprint${suffix}.txt`);
    },
    IMPORT_TIMEOUT
  );
});

it.each(LOCALES)(
  "%s: names who runs the platform, whose people see the data and whose mailbox gets the bounces",
  async (locale) => {
    const { PrivacyPolicy } = await importPinned(loadPages[locale]);
    const policy = (operator: typeof OPERATOR | null) =>
      textOf(createElement(PrivacyPolicy, { chapter: BERLIN_MITTE, platform: PLATFORM, operator, date: "2026" }));
    const mailbox = /sein Postfach|its mailbox/;
    const access = /Zugriff auf alle Daten|access all data/;
    expect(policy(null)).not.toContain(OPERATOR.address);
    expect(policy(null)).not.toMatch(access);
    expect(policy(OPERATOR)).toContain(OPERATOR.address);
    expect(policy(OPERATOR)).toMatch(mailbox);
    expect(policy(OPERATOR)).toMatch(access);
  },
  IMPORT_TIMEOUT
);

it(
  "a section, paragraph or list item added in one language is missing in the other",
  async () => {
    const structures = [];
    for (const locale of LOCALES) {
      const pages = await importPinned(loadPages[locale]);
      const policy = createElement(pages.PrivacyPolicy, { chapter: BERLIN_MITTE, platform: PLATFORM, operator: OPERATOR, date: "2026" });
      const html = [policy, createElement(pages.Imprint, { chapter: BERLIN_MITTE })].map((page) => renderToStaticMarkup(page));
      // Per section; the note about the binding version stands before the first one
      structures.push(html.map((page) => page.split("<section>").slice(1).map((s) => (s.match(/<(p|li|strong|a)\b/g) ?? []).join(""))));
    }
    expect(structures[1]).toEqual(structures[0]);
  },
  IMPORT_TIMEOUT
);
