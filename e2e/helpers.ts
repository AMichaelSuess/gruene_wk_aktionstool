import type { Locator, Page, Request } from "@playwright/test";
import { expect } from "./test";

/**
 * The card with the heading `title` that contains a button or link `button`
 * (action list, teams, districts). Outer containers also contain heading and
 * button, so the innermost match (the last one in document order) is the card.
 */
export function card(page: Page, title: string, button = "Bearbeiten"): Locator {
  return page
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .filter({ has: page.getByRole("button", { name: button, exact: true }).or(page.getByRole("link", { name: button, exact: true })) })
    .last();
}

/** What pages show in either language until their data is there */
export const LOADING = /^(Lade|Loading)\b/;

/**
 * Opens a page and waits for its data. "networkidle" alone is not enough: on a slow
 * machine the network can be quiet before React has started, and the page then
 * still has no session and no data. Every page asks for the session, after its own
 * first requests, so its answer shows that they have all been sent.
 */
export async function openLoaded(page: Page, path: string) {
  const open = new Set<Request>();
  let lastChange = Date.now();
  const started = (request: Request) => {
    open.add(request);
    lastChange = Date.now();
  };
  const ended = (request: Request) => {
    open.delete(request);
    lastChange = Date.now();
  };
  page.on("request", started).on("requestfinished", ended).on("requestfailed", ended);
  try {
    const session = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/auth/session");
    await Promise.all([session, page.goto(path)]);
    // The quiet time leaves room for requests that depend on an answer
    await expect.poll(() => open.size === 0 && Date.now() - lastChange >= 500, { message: `${path} has loaded its data`, intervals: [100] }).toBe(true);
  } finally {
    page.off("request", started).off("requestfinished", ended).off("requestfailed", ended);
  }
}

/** The text of the page without the credit in the footer, which names the authors of the app in every chapter */
export async function textOf(page: Page): Promise<string> {
  const text = await page.locator("body").innerText();
  return text.replace(/(auf Basis des Aktionstools von|based on the action tool of) .*/, "");
}

/** Date input value (yyyy-mm-dd) a number of days from today. */
export function dateInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

/**
 * 320px = narrowest common phone, 900px = tablet with sidebar (where the
 * content is narrowest), 1280px = desktop. 320 instead of 375 leaves room, because fonts in real
 * browsers often run a little wider than in the test Chromium.
 */
const WIDTHS = [320, 900, 1280];

/** Opens something once and checks it at every width: loading it again for each one takes much longer */
export async function atEveryWidth(page: Page, open: () => Promise<void>, check: (width: number) => Promise<void>) {
  await page.setViewportSize({ width: WIDTHS[0], height: 800 });
  await open();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    // The header measures its new width and then renders again (HeaderRow.tsx)
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await check(width);
  }
}

/**
 * No internal content may be wider than its space: otherwise the page
 * scrolls sideways, or columns and buttons sit outside a box.
 */
export async function expectFitsEveryWidth(page: Page, paths: string[]) {
  for (const path of paths) {
    const open = async () => {
      await openLoaded(page, path);
      await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
      await expect(page.getByText(LOADING), path).toHaveCount(0);
    };
    await atEveryWidth(page, open, async (width) => {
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
    });
  }
}

/** Sets a filter in every row that has the chips named: neither a chip nor a label may move, or the next click misses */
export async function expectFiltersStayInPlace(page: Page, chips: string[]) {
  const rows = page.getByRole("group").filter({ has: page.getByRole("button", { name: "Alle", exact: true }) });
  const positions = () =>
    rows.evaluateAll((groups) =>
      groups.flatMap((group) =>
        [group, ...group.querySelectorAll("button, :scope > span")].map((e) => {
          const { x, y, width, height } = e.getBoundingClientRect();
          return `${e.textContent}: ${[x, y, width, height].map((n) => n.toFixed(1)).join(" ")}`;
        }),
      ),
    );
  // Chips that are loaded, like the districts, come later than the others
  for (const name of chips) await expect(rows.getByRole("button", { name, exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = await positions();
  expect(before.length).toBeGreaterThan(chips.length);
  for (const name of chips) {
    const chip = rows.getByRole("button", { name, exact: true });
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  }
  // toPass: a chip goes down while it is pressed
  await expect(async () => expect(await positions()).toEqual(before)).toPass({ timeout: 3000 });
}
