/**
 * Security tests: the address of a request decides which chapter it belongs to
 *
 * A host nobody has registered gets nothing, and what comes after the proxy sees
 * the address that was checked, never one that a visitor made up.
 */
import { NextRequest, type NextFetchEvent } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chapterOfHost } from "@/lib/chapter-settings";
import proxy from "@/proxy";
import { BERLIN_MITTE, BERLIN_MITTE_SETTINGS, chapterFrom } from "../chapter-fixtures";

vi.mock("@/lib/auth", () => ({ auth: (handler: (req: unknown) => unknown) => handler }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

const { hostname, origin } = BERLIN_MITTE;
const FORMER = "former.example.org";

// Next.js behind the reverse proxy: its own address in the URL, the real one in the header
const send = (host: string, path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  proxy(new NextRequest(`http://0.0.0.0:3000${path}`, { ...init, headers: { ...init.headers, host } }), {} as NextFetchEvent);
/** What the page or handler gets to see */
const passedOn = (res: Response, name: string) => res.headers.get(`x-middleware-request-${name}`);

beforeEach(() => {
  vi.mocked(chapterOfHost).mockImplementation(async (host) => (host === hostname || host === FORMER ? BERLIN_MITTE : null));
});

describe("a host nobody has registered", () => {
  it.each(["/", "/de/login", "/api/actions", "/api/districts", "/api/auth/session", "/favicon.ico", "/embed/actions/a1", "/api/healthy", "/de/api/health"])(
    "%s → 404",
    async (path) => {
      const res = await send("evil.example", path, { headers: { "x-forwarded-host": hostname } });
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("Not found");
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(res.headers.get("content-security-policy")).toContain("frame-ancestors");
    }
  );

  it("writing requests too", async () => {
    expect((await send("evil.example", "/api/signups", { method: "POST" })).status).toBe(404);
  });

  it("no host at all: only the images that Next.js asks itself for", async () => {
    const ask = (path: string) => proxy(new NextRequest(`http://0.0.0.0:3000${path}`), {} as NextFetchEvent);
    expect((await ask("/logo_green.png")).headers.get("x-middleware-next")).toBe("1");
    for (const path of ["/", "/de/login", "/api/actions", "/embed/actions/a1"]) expect((await ask(path)).status, path).toBe(404);
  });

  it("health check and cron jobs are called on the machine itself", async () => {
    for (const path of ["/api/health", "/api/cron/daily-summary"]) {
      expect((await send("localhost:3000", path)).headers.get("x-middleware-next"), path).toBe("1");
    }
  });
});

describe("a registered host", () => {
  it("pages are only read: made-up Server Actions never reach Next.js, which would log them", async () => {
    for (const path of ["/", "/de", "/de/login", "/en/manage/actions"]) {
      expect((await send(hostname, path, { method: "POST", headers: { "next-action": "x" } })).status, path).toBe(405);
    }
    expect((await send(hostname, "/api/signups", { method: "POST" })).headers.get("x-middleware-next")).toBe("1");
  });

  it("overwrites the headers that Auth.js and Next.js believe", async () => {
    const res = await send(hostname, "/api/auth/session", { headers: { "x-forwarded-host": "evil.example", "x-forwarded-proto": "http" } });
    expect(passedOn(res, "x-forwarded-host")).toBe(hostname);
    expect(passedOn(res, "x-forwarded-proto")).toBe("https");
    expect(passedOn(res, "host")).toBe(hostname);
  });

  it("redirects have the address of the chapter", async () => {
    expect((await send(hostname, "/?actions=a1")).headers.get("location")).toBe(`${origin}/de?actions=a1`);
    expect((await send(hostname, "/de/manage/actions")).headers.get("location")).toBe(`${origin}/de/login`);
  });

  it("another domain leads to the primary one, with everything in the link", async () => {
    const res = await send(FORMER, "/de/unsubscribe?token=t1");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe(`${origin}/de/unsubscribe?token=t1`);
  });

  it("writes only from pages of the primary domain", async () => {
    const post = (host: string, from: string) => send(host, "/api/signups", { method: "POST", headers: { origin: from } });
    expect((await post(hostname, origin)).status).toBe(200);
    expect((await post(FORMER, `https://${FORMER}`)).status).toBe(403);
    // The page of another chapter is another site
    const other = chapterFrom(BERLIN_MITTE_SETTINGS, "leipzig.example.org");
    expect((await post(hostname, other.origin)).status).toBe(403);
  });
});

describe("an archived chapter", () => {
  beforeEach(() => {
    vi.mocked(chapterOfHost).mockResolvedValue({ ...BERLIN_MITTE, archived: true });
  });

  it.each(["/", "/de", "/de/signup?actions=a1", "/de/login", "/de/login/confirm", "/de/manage/actions", "/embed/actions/a1", "/de/new-page"])(
    "%s → the page that says so",
    async (path) => {
      const res = await send(hostname, path);
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe(`${origin}/de/closed`);
    }
  );

  it("no signup, no login, no data", async () => {
    for (const [path, method] of [["/api/signups", "POST"], ["/api/login-links", "POST"], ["/api/auth/callback/credentials", "POST"], ["/api/auth/csrf", "GET"], ["/api/actions", "GET"], ["/api/districts", "GET"], ["/api/new-route", "GET"]]) {
      const res = await send(hostname, path, { method, headers: { origin } });
      expect(res.status, path).toBe(410);
      expect(await res.json(), path).toMatchObject({ code: "chapterClosed" });
    }
    // Pages ask who is logged in: nobody
    expect(await (await send(hostname, "/api/auth/session")).json()).toBeNull();
  });

  it("links in emails and the legal pages keep working", async () => {
    for (const path of ["/de/unsubscribe?token=t1", "/en/privacy", "/de/imprint", "/de/login/keep-account", "/de/closed", "/logo.svg"]) {
      expect((await send(hostname, path)).headers.get("x-middleware-next"), path).toBe("1");
    }
    for (const path of ["/api/signups/unsubscribe", "/api/signups/lookup", "/api/accounts/keep"]) {
      expect((await send(hostname, path, { method: "POST", headers: { origin } })).status, path).toBe(200);
      expect((await send(hostname, path, { method: "POST", headers: { origin: "https://evil.example" } })).status, path).toBe(403);
    }
  });
});

it("without the database, nothing is guessed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(chapterOfHost).mockRejectedValue(new Error("down"));
  expect((await send(hostname, "/de")).status).toBe(503);
  expect((await send("localhost:3000", "/api/health")).status).toBe(200);
});
