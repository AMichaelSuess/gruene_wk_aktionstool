/** Logs in once per role and stores the session for the other specs. */
import { test, expect } from "./test";
import { ADMIN, EXPERT, VOLUNTEER } from "./fixtures";
import { login, loginAsVolunteer } from "./login";

for (const [role, account] of [["expert", EXPERT], ["admin", ADMIN]] as const) {
  test(`log in as ${role}`, async ({ page }) => {
    await login(page, account);

    await expect(page).toHaveURL("/de/manage/actions");
    await expect(page.getByRole("heading", { name: "Aktionen", level: 1 })).toBeVisible();
    await page.context().storageState({ path: `e2e/.auth/${role}.json` });
  });
}

test("log in as volunteer", async ({ page }) => {
  await loginAsVolunteer(page, VOLUNTEER.email);
  await expect(page).toHaveURL("/de/manage/my-signups");
  await page.context().storageState({ path: "e2e/.auth/volunteer.json" });
});
