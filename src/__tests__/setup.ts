import { vi } from "vitest";

// after() from next/server needs the request context of Next.js, which tests
// don't have. Here the callback runs right away (without waiting for it), as
// it would after the response has been sent.
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    after: vi.fn((task: Promise<unknown> | (() => unknown)) => {
      if (typeof task === "function") void task();
    }),
  };
});

// The settings come from the database, which tests don't have: every test runs
// as Berlin-Mitte. Tests of the module itself use vi.importActual or vi.unmock.
vi.mock("@/lib/chapter-settings", async () => {
  const { BERLIN_MITTE } = await import("./chapter-fixtures");
  return { getChapterSettings: vi.fn(async () => BERLIN_MITTE), forgetChapterSettings: vi.fn(), publicSettings: vi.fn() };
});
