/** Logs in once per role and stores the session for the expert and admin specs. */
import { test, expect } from "./test";
import { ADMIN, EXPERT } from "./fixtures";
import { login } from "./login";

for (const [role, account] of [["expert", EXPERT], ["admin", ADMIN]] as const) {
  test(`log in as ${role}`, async ({ page }) => {
    await login(page, account);

    await expect(page).toHaveURL("/manage/actions");
    await expect(page.getByRole("heading", { name: "Aktionen", level: 1 })).toBeVisible();
    await page.context().storageState({ path: `e2e/.auth/${role}.json` });
  });
}
