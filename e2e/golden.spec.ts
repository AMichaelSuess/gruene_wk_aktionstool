/**
 * Golden masters: every page as it renders the E2E data, and every download
 * (exports, import template, calendar), in every language, see e2e/golden.ts.
 *
 * The pages run side by side, so a test here must not change what another one
 * shows. Runs before the other specs (see playwright.config.ts), so no test has
 * cancelled, edited or deleted anything yet. Only reads: opening a page or a
 * download never changes the actions or sends mail (exports only add an
 * audit log entry).
 */
import type { Page } from "@playwright/test";
import { test, db } from "./test";
import { LOCALES, localePath, type Locale } from "../src/i18n/locales";
import { FIRST_CHAPTER_ID } from "../src/lib/chapter-import";
import { downloadPath } from "../src/lib/download-locale";
import { ACTIONS, ADMIN, EXPERT, TEAM_MITTE_ID, VOLUNTEER, VOLUNTEER_NOT_ASKED } from "./fixtures";
import { expectGoldenDownload, expectGoldenPage } from "./golden";
import { accountLink, loginLink, passwordLink } from "./login";

const { publicAction, unsubscribeAction, deleteSignup, fullAction } = ACTIONS;

/** In every language; a download without a language is German */
function recordDownloads(downloads: [name: string, path: string][]) {
  for (const [name, path] of downloads) {
    test(name, async ({ page }) => {
      await expectGoldenDownload(page, path, name);
    });
    test(`${name} in English`, async ({ page }) => {
      await expectGoldenDownload(page, downloadPath("en", path), name);
    });
  }
}

/** `button` is clicked first, e.g. to open a dialog */
type GoldenPage = [name: string, path: string | (() => Promise<string>), button?: Record<Locale, string>];

function record(pages: GoldenPage[]) {
  for (const [name, path, button] of pages) {
    for (const locale of LOCALES) {
      test(locale === "de" ? name : `${name} in English`, async ({ page }) => {
        const address = typeof path === "string" ? path : await path();
        const prepare = button && ((page: Page) => page.getByRole("button", { name: button[locale], exact: true }).first().click());
        await expectGoldenPage(page, localePath(locale, address), name, prepare);
      });
    }
  }
}

test.describe("public", () => {
  record([
    ["public-actions", "/"],
    ["public-actions-shared", `/?actions=${publicAction.id},${fullAction.id}`],
    ["public-signup", `/signup?actions=${publicAction.id},${unsubscribeAction.id}`],
    ["public-signup-full", `/signup?actions=${fullAction.id}`],
    ["public-unsubscribe", `/unsubscribe?token=${unsubscribeAction.signup.cancelToken}`],
    ["public-privacy", "/privacy"],
    ["public-imprint", "/imprint"],
    ["public-login", "/login"],
    ["public-login-address", `/my-signups?email=${unsubscribeAction.signup.email}`],
    ["public-keep-account", "/login/keep-account#token=x"],
    ["public-keep-account-invalid", "/login/keep-account"],
    ["public-login-confirm", () => loginLink(EXPERT.email)],
    ["public-login-confirm-volunteer", () => loginLink(VOLUNTEER.email)],
    ["public-login-confirm-volunteer-consent", () => loginLink(VOLUNTEER_NOT_ASKED.email)],
    ["public-login-confirm-new-account", () => loginLink("nobody@e2e.test")],
    ["public-create-account", () => accountLink(unsubscribeAction.signup.email)],
    ["public-create-account-invalid", "/login/create-account"],
    ["public-login-confirm-invalid", "/login/confirm"],
    ["public-login-account-deleted", "/login?accountDeleted=1"],
    ["public-set-password", () => passwordLink(EXPERT.email)],
    ["public-set-password-invalid", "/login/set-password"],
    ["embed-action", `/embed/actions/${publicAction.id}`],
  ]);
  recordDownloads([
    ["public-calendar-ics", `/api/actions/${publicAction.id}/calendar`],
    ["public-calendar-google", `/api/actions/${publicAction.id}/calendar/google`],
  ]);
});

const expertUserId = async () => (await db.user.findUniqueOrThrow({ where: { email: EXPERT.email } })).id;
const volunteerUserId = async () => (await db.user.findUniqueOrThrow({ where: { email: VOLUNTEER.email } })).id;
const adminUserId = async () => (await db.user.findUniqueOrThrow({ where: { email: ADMIN.email } })).id;
const firstDistrictId = async () => (await db.district.findFirstOrThrow({ orderBy: { number: "asc" } })).id;

test.describe("volunteer", () => {
  test.use({ storageState: "e2e/.auth/volunteer.json" });
  record([["volunteer-my-signups-empty", "/manage/my-signups"]]);

  // Only for these pages, so the counts on the others stay as they are: the tag
  // makes them run after all others (playwright.config.ts)
  test.describe("with signups", { tag: "@adds-signups" }, () => {
    test.beforeAll(async () => {
      const details = { email: VOLUNTEER.email, firstName: "Vera", lastName: "Freiwillig" };
      await db.signup.createMany({
        data: [
          { ...details, chapterId: FIRST_CHAPTER_ID, actionId: publicAction.id, phone: "0170 7777777" },
          { ...details, chapterId: FIRST_CHAPTER_ID, actionId: deleteSignup.id, phone: "0170 7777777", signalName: "vera.12" },
        ],
      });
    });
    test.afterAll(async () => {
      await db.signup.deleteMany({ where: { email: VOLUNTEER.email } });
    });
    record([
      ["volunteer-my-signups", "/manage/my-signups"],
      [
        "volunteer-my-signups-edit",
        "/manage/my-signups",
        { de: "Angaben ändern", en: "Change my details" },
      ],
      [
        "volunteer-my-signups-unsubscribe",
        "/manage/my-signups",
        { de: "Von der Aktion abmelden", en: "Cancel my signup" },
      ],
    ]);
  });

  record([
    ["volunteer-signup", `/signup?actions=${publicAction.id}`],
    ["volunteer-public-actions", "/"],
    ["volunteer-account", "/manage/account"],
    [
      "volunteer-account-delete",
      "/manage/account",
      { de: "Konto löschen", en: "Delete account" },
    ],
  ]);
});

test.describe("expert", () => {
  test.use({ storageState: "e2e/.auth/expert.json" });
  record([
    ["expert-actions", "/manage/actions"],
    ["expert-action-edit", `/manage/actions/${publicAction.id}`],
    ["expert-action-signups", `/manage/actions/${deleteSignup.id}/signups`],
    ["expert-statistics", "/manage/statistics"],
    ["expert-users", "/manage/users"],
    ["expert-my-signups", "/manage/my-signups"],
    ["expert-account", "/manage/account"],
  ]);
  recordDownloads([
    ["expert-export-actions-xlsx", "/api/actions/export?format=xlsx"],
    ["expert-export-signups-xlsx", "/api/signups/export?format=xlsx"],
    ["expert-export-statistics-xlsx", "/api/statistics/export"],
  ]);
});

test.describe("admin", () => {
  test.use({ storageState: "e2e/.auth/admin.json" });
  record([
    ["admin-actions", "/manage/actions"],
    ["admin-action-new", "/manage/actions/new"],
    ["admin-action-edit", `/manage/actions/${publicAction.id}`],
    ["admin-action-edit-with-signup", `/manage/actions/${unsubscribeAction.id}`],
    ["admin-action-signups", `/manage/actions/${deleteSignup.id}/signups`],
    ["admin-action-signups-full", `/manage/actions/${fullAction.id}/signups`],
    ["admin-statistics", "/manage/statistics"],
    ["admin-users", "/manage/users"],
    ["admin-users-volunteers", "/manage/users", { de: "Freiwillige", en: "Volunteers" }],
    ["admin-user-new", "/manage/users/new"],
    ["admin-user-edit-volunteer", async () => `/manage/users/${await volunteerUserId()}`],
    ["admin-user-edit", async () => `/manage/users/${await expertUserId()}`],
    ["admin-user-edit-self", async () => `/manage/users/${await adminUserId()}`],
    ["admin-teams", "/manage/teams"],
    ["admin-team-new", "/manage/teams/new"],
    ["admin-team-edit", `/manage/teams/${TEAM_MITTE_ID}`],
    ["admin-districts", "/manage/districts"],
    ["admin-district-edit", async () => `/manage/districts/${await firstDistrictId()}`],
    ["admin-account", "/manage/account"],
  ]);
  recordDownloads([
    ["admin-export-actions-xlsx", "/api/actions/export?format=xlsx"],
    ["admin-export-actions-txt", "/api/actions/export?format=txt"],
    ["admin-export-actions-team-txt", `/api/actions/export?format=txt&teamId=${TEAM_MITTE_ID}&activeOnly=true`],
    ["admin-export-signups-xlsx", "/api/signups/export?format=xlsx"],
    ["admin-export-signups-txt", "/api/signups/export?format=txt"],
    ["admin-export-signups-action-txt", `/api/signups/export?format=txt&actionId=${unsubscribeAction.id}`],
    ["admin-export-statistics-xlsx", "/api/statistics/export"],
    ["admin-import-template-xlsx", "/api/actions/import-template"],
  ]);
});
