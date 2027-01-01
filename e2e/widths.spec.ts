/**
 * No internal page is wider than its screen, in every language.
 *
 * The pages run side by side with the golden masters (see playwright.config.ts),
 * so a test here must only read. The page of the settings needs another account:
 * settings.spec.ts.
 */
import { LOCALES, localePath } from "../src/i18n/locales";
import type { AdminUser } from "../src/lib/api";
import { FIRST_CHAPTER_ID } from "../src/lib/first-chapter";
import { expectFitsEveryWidth } from "./helpers";
import { db, test } from "./test";

test.use({ storageState: "e2e/.auth/admin.json" });

const chapterId = FIRST_CHAPTER_ID;
const actionId = async () => (await db.action.findFirstOrThrow({ where: { chapterId } })).id;
const teamId = async () => (await db.team.findFirstOrThrow({ where: { chapterId } })).id;
const userId = async (role: "EXPERT" | "VOLUNTEER") => (await db.membership.findFirstOrThrow({ where: { chapterId, role } })).userId;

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

  // The people in the test data have short addresses and few teams, and none is a platform admin
  for (const locale of LOCALES) {
    test(`/manage/users with long addresses and many teams (${locale})`, async ({ page }) => {
      await page.route("**/api/users", async (route) => {
        const response = await route.fetch();
        const users = (await response.json()) as AdminUser[];
        const teams = ["Team Haustürwahlkampf", "Team Flyern", "Team Infostand", "Team Plakatieren", "Team Südwest"].map((name) => ({ id: name, name }));
        await route.fulfill({
          response,
          json: users.map((user, i) => ({ ...user, platformAdmin: i === 0, name: "Annemarie Musterfrau-Beispiel", email: "annemarie.musterfrau-beispiel@kreisverband.example", teams })),
        });
      });
      await expectFitsEveryWidth(page, [localePath(locale, "/manage/users")]);
    });
  }
});
