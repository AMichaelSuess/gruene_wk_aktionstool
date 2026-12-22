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
