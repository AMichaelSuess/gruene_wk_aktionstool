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

// Tests replace the client in @/lib/db by a mock, which the limited client can't
// extend. Here it only adds the ID of the chapter; that it limits every query is
// tested in lib/chapter-db.test.ts and, with a real database, in isolation/.
vi.mock("@/lib/chapter-db", async () => {
  const { FIRST_CHAPTER_ID } = await import("@/lib/chapter-import");
  const { prisma } = await import("@/lib/db");
  const withChapter = (client: object): object =>
    new Proxy(client, {
      get(target, key) {
        if (key === "chapterId") return FIRST_CHAPTER_ID;
        const value: unknown = Reflect.get(target, key);
        if (key !== "$transaction" || typeof value !== "function") return value;
        return (work: unknown) =>
          (value as (work: unknown) => unknown)(
            typeof work === "function" ? (tx: object) => (work as (tx: object) => unknown)(withChapter(tx)) : work
          );
      },
    });
  return {
    chapterDb: () => withChapter(prisma),
    currentDb: () => Promise.resolve(withChapter(prisma)),
    currentChapterId: () => Promise.resolve(FIRST_CHAPTER_ID),
    lockUntilCommit: vi.fn(),
  };
});

// The settings come from the database, which tests don't have: every test runs
// as Berlin-Mitte. Tests of the module itself use vi.importActual or vi.unmock.
vi.mock("@/lib/chapter-settings", async () => {
  const { BERLIN_MITTE } = await import("./chapter-fixtures");
  return {
    getChapterSettings: vi.fn(async () => BERLIN_MITTE),
    chapterOfHost: vi.fn(async () => BERLIN_MITTE),
    liveChapters: vi.fn(async () => [BERLIN_MITTE]),
    openedChapters: vi.fn(async () => [BERLIN_MITTE]),
    forgetChapterSettings: vi.fn(),
    publicSettings: vi.fn(),
  };
});
