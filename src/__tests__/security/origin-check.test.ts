/**
 * Security tests: writing API requests only from our own site.
 *
 * SameSite=Lax does not protect against other subdomains of the same domain.
 * A foreign site could otherwise use the cookie of a logged-in admin to
 * e.g. create an admin account with a text/plain POST.
 */
import { NextRequest } from "next/server";
import { describe, it, expect, vi } from "vitest";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";

vi.mock("@/lib/auth", () => ({ auth: (handler: unknown) => handler }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

const APP = "https://aktionen.gruene-mitte.de";

describe("isCrossOriginWrite", () => {
  it("blocks POST from another subdomain", () => {
    expect(isCrossOriginWrite("POST", "https://www.gruene-mitte.de", APP)).toBe(true);
  });

  it("blocks PUT, PATCH and DELETE from a foreign origin", () => {
    for (const m of ["PUT", "PATCH", "DELETE"]) {
      expect(isCrossOriginWrite(m, "https://evil.example", APP)).toBe(true);
    }
  });

  it("blocks origin 'null' (e.g. from a sandbox or data: URL)", () => {
    expect(isCrossOriginWrite("POST", "null", APP)).toBe(true);
  });

  it("blocks the same domain with another scheme or port", () => {
    expect(isCrossOriginWrite("POST", "http://aktionen.gruene-mitte.de", APP)).toBe(true);
    expect(isCrossOriginWrite("POST", "https://aktionen.gruene-mitte.de:8443", APP)).toBe(true);
  });

  it("lets requests from our own site through", () => {
    expect(isCrossOriginWrite("POST", APP, APP)).toBe(false);
  });

  it("lets requests without an origin through (curl, cron)", () => {
    expect(isCrossOriginWrite("POST", null, APP)).toBe(false);
  });

  it("lets reading requests through", () => {
    expect(isCrossOriginWrite("GET", "https://evil.example", APP)).toBe(false);
    expect(isCrossOriginWrite("HEAD", "https://evil.example", APP)).toBe(false);
  });
});

describe("appOrigin", () => {
  it("takes the origin from NEXTAUTH_URL, without the path", () => {
    expect(appOrigin("http://localhost:3000", "https://aktionen.gruene-mitte.de/")).toBe(APP);
  });

  it("falls back to the origin of the request without NEXTAUTH_URL", () => {
    expect(appOrigin("http://localhost:3200", "")).toBe("http://localhost:3200");
  });
});

describe("proxy.ts", () => {
  async function send(method: string, path: string, origin: string) {
    const { default: proxy } = await import("@/proxy");
    return proxy(new NextRequest(`http://localhost:3000${path}`, { method, headers: { origin } }), {} as never);
  }

  it("refuses writing API requests from other sites", async () => {
    vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
    for (const path of ["/api/signups", "/api/me/password", "/api/actions/a1/cancel"]) {
      expect((await send("POST", path, "https://evil.example.org")).status, path).toBe(403);
      expect((await send("POST", path, "http://localhost:3000")).status, path).toBe(200);
      expect((await send("GET", path, "https://evil.example.org")).status, path).toBe(200);
    }
    vi.unstubAllEnvs();
  });
});
