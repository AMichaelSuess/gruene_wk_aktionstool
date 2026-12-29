/**
 * No internal page is wider than its screen, in every language.
 *
 * The pages run side by side with the golden masters (see playwright.config.ts),
 * so a test here must only read. The page of the settings needs another account:
 * settings.spec.ts.
 */
import { LOCALES, localePath } from "../src/i18n/locales";
import { expectFitsEveryWidth } from "./helpers";
import { db, test } from "./test";

test.use({ storageState: "e2e/.auth/admin.json" });

const actionId = async () => (await db.action.findFirstOrThrow()).id;
const teamId = async () => (await db.team.findFirstOrThrow()).id;
const districtId = async () => (await db.district.findFirstOrThrow()).id;
const userId = async (role: "EXPERT" | "VOLUNTEER") => (await db.membership.findFirstOrThrow({ where: { role } })).userId;

/** The name in the test title, and the address if it contains an ID */
const PAGES: [name: string, path?: () => Promise<string>][] = [
  ["/manage/actions"],
  ["/manage/actions/new"],
  ["/manage/actions/[id]", async () => `/manage/actions/${await actionId()}`],
  ["/manage/actions/[id]/signups", async () => `/manage/actions/${await actionId()}/signups`],
  ["/manage/statistics"],
  ["/manage/users"],
  ["/manage/users/new"],
  ["/manage/users/[id] of an expert", async () => `/manage/users/${await userId("EXPERT")}`],
  ["/manage/users/[id] of a volunteer", async () => `/manage/users/${await userId("VOLUNTEER")}`],
  ["/manage/teams"],
  ["/manage/teams/new"],
  ["/manage/teams/[id]", async () => `/manage/teams/${await teamId()}`],
  ["/manage/districts"],
  ["/manage/districts/[id]", async () => `/manage/districts/${await districtId()}`],
  ["/manage/my-signups"],
  ["/manage/account"],
];

test.describe("no internal page is too wide", () => {
  for (const [name, path] of PAGES) {
    for (const locale of LOCALES) {
      test(`${name} (${locale})`, async ({ page }) => {
        await expectFitsEveryWidth(page, [localePath(locale, path ? await path() : name)]);
      });
    }
  }
});
