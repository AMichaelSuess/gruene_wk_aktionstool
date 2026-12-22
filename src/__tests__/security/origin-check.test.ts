/**
 * Security tests: writing API requests only from our own site.
 *
 * SameSite=Lax does not protect against other subdomains of the same domain.
 * A foreign site could otherwise use the cookie of a logged-in admin to
 * e.g. create an admin account with a text/plain POST.
 */
import { describe, it, expect } from "vitest";
import { appOrigin, isCrossOriginWrite } from "@/lib/same-origin";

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
  it("checks all API routes", async () => {
    const { readFileSync } = await import("fs");
    const source = readFileSync("src/proxy.ts", "utf8");
    expect(source).toMatch(/"\/api\/:path\*"/);
    expect(source).toContain("isCrossOriginWrite");
  });
});
