/**
 * Golden masters: every page as it renders the E2E data, and every download
 * (exports, import template, calendar), see e2e/golden.ts.
 *
 * Runs before the other specs (see playwright.config.ts), so no test has
 * cancelled, edited or deleted anything yet. Only reads: opening a page or a
 * download never changes the actions or sends mail (exports only add an
 * audit log entry).
 */
import { test, db } from "./test";
import { AKTIONEN, ADMIN, EXPERT, TEAM_MITTE_ID } from "./fixtures";
import { expectGoldenDownload, expectGoldenPage } from "./golden";

const { oeffentlich, abmelden, anmeldungLoeschen, voll } = AKTIONEN;

function recordDownloads(downloads: [name: string, path: string][]) {
  for (const [name, path] of downloads) {
    test(name, async ({ page }) => {
      await expectGoldenDownload(page, path, name);
    });
  }
}

function record(pages: [name: string, path: string | (() => Promise<string>)][]) {
  for (const [name, path] of pages) {
    test(name, async ({ page }) => {
      await expectGoldenPage(page, typeof path === "string" ? path : await path(), name);
    });
  }
}

test.describe("public", () => {
  record([
    ["public-actions", "/"],
    ["public-actions-shared", `/?actions=${oeffentlich.id},${voll.id}`],
    ["public-signup", `/signup?actions=${oeffentlich.id},${abmelden.id}`],
    ["public-signup-full", `/signup?actions=${voll.id}`],
    ["public-my-signups", `/my-signups?email=${abmelden.anmeldung.email}`],
    ["public-unsubscribe", `/unsubscribe?token=${abmelden.anmeldung.cancelToken}`],
    ["public-privacy", "/privacy"],
    ["public-imprint", "/imprint"],
    ["public-login", "/login"],
    ["embed-action", `/embed/actions/${oeffentlich.id}`],
  ]);
  recordDownloads([
    ["public-calendar-ics", `/api/actions/${oeffentlich.id}/calendar`],
    ["public-calendar-google", `/api/actions/${oeffentlich.id}/calendar/google`],
  ]);
});

const expertUserId = async () => (await db.user.findUniqueOrThrow({ where: { email: EXPERT.email } })).id;
const adminUserId = async () => (await db.user.findUniqueOrThrow({ where: { email: ADMIN.email } })).id;
const firstDistrictId = async () => (await db.wahlkreis.findFirstOrThrow({ orderBy: { nummer: "asc" } })).id;

test.describe("expert", () => {
  test.use({ storageState: "e2e/.auth/expert.json" });
  record([
    ["expert-actions", "/manage/actions"],
    ["expert-action-edit", `/manage/actions/${oeffentlich.id}`],
    ["expert-action-signups", `/manage/actions/${anmeldungLoeschen.id}/signups`],
    ["expert-statistics", "/manage/statistics"],
    ["expert-users", "/manage/users"],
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
    ["admin-action-edit", `/manage/actions/${oeffentlich.id}`],
    ["admin-action-edit-with-signup", `/manage/actions/${abmelden.id}`],
    ["admin-action-signups", `/manage/actions/${anmeldungLoeschen.id}/signups`],
    ["admin-action-signups-full", `/manage/actions/${voll.id}/signups`],
    ["admin-statistics", "/manage/statistics"],
    ["admin-users", "/manage/users"],
    ["admin-user-new", "/manage/users/new"],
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
    ["admin-export-signups-action-txt", `/api/signups/export?format=txt&actionId=${abmelden.id}`],
    ["admin-export-statistics-xlsx", "/api/statistics/export"],
    ["admin-import-template-xlsx", "/api/actions/import-template"],
  ]);
});
