/**
 * The log: levels, format, and that neither personal data nor secrets get into it,
 * also not through errors and libraries that quote them.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";

let info: MockInstance<typeof console.info>;
let error: MockInstance<typeof console.error>;
const lines = (spy: MockInstance) => spy.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);
const loadLog = () => import("@/lib/log");

beforeEach(() => {
  vi.resetModules();
  info = vi.spyOn(console, "info").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("levels", () => {
  it("info by default, an unknown value too; debug in development", async () => {
    const { logLevel } = await loadLog();
    expect(logLevel({})).toBe("info");
    expect(logLevel({ LOG_LEVEL: "loud" })).toBe("info");
    expect(logLevel({ NODE_ENV: "development" })).toBe("debug");
    expect(logLevel({ NODE_ENV: "development", LOG_LEVEL: " WARN " })).toBe("warn");
  });

  it("leaves out what is below the level, errors go to stderr", async () => {
    vi.stubEnv("LOG_LEVEL", "warn");
    const { log } = await loadLog();
    log.info("NOTHING");
    log.warn("ODD", { count: 1 });
    log.error("BROKEN");
    expect(lines(info)).toEqual([{ at: expect.any(String) as string, level: "warn", event: "ODD", count: 1 }]);
    expect(lines(error)).toEqual([expect.objectContaining({ level: "error", event: "BROKEN" })]);
  });

  it("the audit log is complete at every level, and says how suspicious a line is", async () => {
    vi.stubEnv("LOG_LEVEL", "error");
    const { audit } = await import("@/lib/audit");
    audit("TEAM_DELETED", "user-1", { chapterId: "chapter-1", teamId: "team-1" });
    audit("ACCESS_DENIED", "user-1", { chapterId: null });
    expect(lines(info)).toEqual([
      expect.objectContaining({ audit: true, level: "info", event: "TEAM_DELETED", actorId: "user-1", chapterId: "chapter-1", teamId: "team-1" }),
      expect.objectContaining({ level: "warn", event: "ACCESS_DENIED" }),
    ]);
    expect(lines(info)[1]).not.toHaveProperty("chapterId");
  });
});

describe("the same problem again and again", () => {
  it("writes 5 lines a minute, then how many were left out", async () => {
    vi.useFakeTimers();
    const { logServerError } = await import("@/lib/audit");
    for (let i = 0; i < 12; i++) logServerError("GET /api/health", new Error("down"));
    logServerError("GET /api/actions", new Error("down"));
    expect(error).toHaveBeenCalledTimes(6);
    vi.advanceTimersByTime(60_001);
    logServerError("GET /api/health", new Error("down"));
    expect(lines(error).at(-1)).toMatchObject({ route: "GET /api/health", suppressed: 7 });
  });
});

describe("personal data and secrets", () => {
  it.each([
    ["550 <kim.muster@example.org> unknown", "550 <[email]> unknown"],
    ["postgresql://app:s3cret@db:5432/x", "postgresql://[credentials]@db:5432/x"],
    ["https://a.example/de/unsubscribe?token=abc", "https://a.example/de/unsubscribe?[…]"],
    ["/login/confirm#token=abc failed", "/login/confirm?[…] failed"],
    ["Bearer abc.def", "Bearer [token]"],
    ["token " + "0a".repeat(32), "token [token]"],
    ["call +49 171 2345678 or 0171/2345678", "call [phone] or [phone]"],
    ["Key (first_name)=(Kim) already exists", "Key (first_name)=([…]) already exists"],
    ['invalid input syntax for type uuid: "Kim"', 'invalid input syntax for type uuid: "[…]"'],
  ])("%s", async (text, expected) => {
    const { redact } = await loadLog();
    expect(redact(text)).toBe(expected);
  });

  it("keeps IDs, IP addresses, times and hosts", async () => {
    const { redact } = await loadLog();
    for (const text of ["01234567-89ab-4def-8123-456789abcdef", "00000000-0000-4000-8000-000000000001", "2a02:3031:260:2e13:27e8:b592:d3c0:214e", "109.42.51.196", "2026-12-30T15:12:41.352Z", "connect ECONNREFUSED 10.0.0.5:5432", "7a6d16c680b0e128"]) {
      expect(redact(text)).toBe(text);
    }
  });

  it("an error: reason, code and frames, without arguments", async () => {
    const { describeError } = await loadLog();
    const failed = Object.assign(new Error('\nInvalid `prisma.user.create()` invocation:\n\n{\n  data: { firstName: "Kim" }\n}\n\nUnique constraint failed on the fields: (`email`)'), {
      name: "PrismaClientKnownRequestError",
      code: "P2002",
    });
    const described = describeError(failed);
    expect(described).toMatchObject({ code: "P2002", message: "Invalid `prisma.user.create()` invocation: Unique constraint failed on the fields: (`email`)" });
    expect(described.stack?.[0]).toMatch(/^at /);
    expect(JSON.stringify(described)).not.toContain("Kim");
  });

  it("frames keep the paths of packages, a message that looks like one is left out", async () => {
    const { describeError } = await loadLog();
    const failed = new Error("x");
    failed.stack = "Error: x\n    at the house of kim@example.org\n    at vn.request (/app/node_modules/@prisma/client/runtime/client.js:65:76)\n    at GET (/app/a.js:1:2)";
    expect(describeError(failed).stack).toEqual(["at vn.request (/app/node_modules/@prisma/client/runtime/client.js:65:76)", "at GET (/app/a.js:1:2)"]);
  });

  it("invalid JSON is not quoted", async () => {
    const { describeError } = await loadLog();
    let caught: unknown;
    try {
      JSON.parse("Kim Muster");
    } catch (thrown) {
      caught = thrown;
    }
    expect(JSON.stringify(describeError(caught))).not.toContain("Kim");
  });

  it("the types refuse fields for personal data", async () => {
    const { log } = await loadLog();
    // @ts-expect-error: never an address
    log.info("X", { email: "kim@example.org" });
    // @ts-expect-error: never a whole object
    log.info("X", { person: { id: "1" } });
  });

  it("links are only shown in development", async () => {
    const { showInDevelopment } = await loadLog();
    vi.stubEnv("NODE_ENV", "production");
    showInDevelopment("Login link: https://…");
    expect(info).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "development");
    showInDevelopment("Login link: https://…");
    expect(info).toHaveBeenCalledWith("Login link: https://…");
  });
});

describe("what Next.js and libraries write to the console", () => {
  const methods = ["log", "info", "warn", "error", "debug"] as const;
  const before = Object.fromEntries(methods.map((method) => [method, console[method]]));
  afterEach(() => {
    Object.assign(console, before);
    delete (globalThis as { consoleBeforeLog?: unknown }).consoleBeforeLog;
  });

  it("becomes one line like ours, without what the error quotes", async () => {
    const { forwardConsole } = await loadLog();
    forwardConsole();
    forwardConsole();
    console.error("⨯", new Error("No mail for kim@example.org\nwith details of Kim"));
    console.log("ready");
    expect(lines(error)).toEqual([expect.objectContaining({ level: "error", event: "CONSOLE", text: "⨯", message: "No mail for [email]" })]);
    expect(lines(info)).toEqual([expect.objectContaining({ level: "info", event: "CONSOLE", text: "ready" })]);
  });
});
