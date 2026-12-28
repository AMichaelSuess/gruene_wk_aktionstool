import type { Locator, Page } from "@playwright/test";
import { expect } from "./test";

/**
 * The card with the heading `title` that contains a button `button`
 * (action list, teams, districts). Outer containers also contain heading and
 * button, so the innermost match (the last one in document order) is the card.
 */
export function card(page: Page, title: string, button = "Bearbeiten"): Locator {
  return page
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .filter({ has: page.getByRole("button", { name: button, exact: true }) })
    .last();
}

/** What pages show in either language until their data is there */
export const LOADING = /^(Lade|Loading)\b/;

/** Date input value (yyyy-mm-dd) a number of days from today. */
export function dateInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

/**
 * No internal content may be wider than its space: otherwise the page
 * scrolls sideways, or columns and buttons sit outside a box.
 * 320px = narrowest common phone, 900px = tablet with sidebar (where the
 * content is narrowest), 1280px = desktop. 320 instead of 375 leaves room, because fonts in real
 * browsers often run a little wider than in the test Chromium.
 */
export async function expectFitsEveryWidth(page: Page, paths: string[]) {
  for (const width of [320, 900, 1280]) {
    await page.setViewportSize({ width: width, height: 800 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
      await expect(page.getByText(LOADING), path).toHaveCount(0);
      const result = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        // Visible boxes with their own scroll area whose content doesn't fit.
        // Input fields always scroll long text, that is intended.
        const tooWide = [...main.querySelectorAll<HTMLElement>("*")]
          .filter((e) => !["INPUT", "TEXTAREA", "SELECT"].includes(e.tagName))
          .filter((e) => e.offsetParent !== null && getComputedStyle(e).overflowX !== "visible")
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => `${e.tagName.toLowerCase()}.${e.className}`);
        // On failure, names the elements that stick out of the content on the right
        const rand = main.getBoundingClientRect().left + main.clientWidth;
        const overflows = [...main.querySelectorAll<HTMLElement>("*")]
          .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().right > rand + 0.5)
          .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent ?? "").trim().slice(0, 40)}"`)
          .slice(0, 5);
        return {
          page: document.documentElement.scrollWidth - window.innerWidth,
          content: main.scrollWidth - main.clientWidth,
          tooWide,
          overflows,
        };
      });
      expect(result, `${path} at ${width}px`).toEqual({ page: 0, content: 0, tooWide: [], overflows: [] });
    }
  }
}
