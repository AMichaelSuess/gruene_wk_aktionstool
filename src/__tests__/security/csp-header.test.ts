/**
 * Security tests: Content-Security-Policy header
 *
 * src/proxy.ts sets it on every response; only the sign-up form for iframes
 * may be framed, by the domains in the settings of the chapter.
 */
import { afterEach, describe, it, expect, vi } from "vitest";
import { NextRequest, type NextFetchEvent } from "next/server";
import nextConfig from "../../../next.config";
import { getChapterSettings } from "@/lib/chapter-settings";
import { tileSourceForCsp } from "@/lib/map-config";
import proxy, { config } from "@/proxy";
import { BERLIN_MITTE } from "../chapter-fixtures";

vi.mock("@/lib/auth", () => ({ auth: (handler: (req: unknown) => unknown) => handler }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

const event = {} as NextFetchEvent;

async function headersFor(path: string) {
  const res = await proxy(new NextRequest(`http://localhost:3000${path}`), event);
  return res.headers;
}

async function cspOf(path: string): Promise<string[]> {
  const value = (await headersFor(path)).get("Content-Security-Policy");
  return value!.split("; ");
}

function embedDomains(...domains: string[]) {
  vi.mocked(getChapterSettings).mockResolvedValue({ ...BERLIN_MITTE, embedDomains: domains });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.mocked(getChapterSettings).mockResolvedValue(BERLIN_MITTE);
});

describe("Content Security Policy", () => {
  // No nonces and 'unsafe-inline' for scripts on purpose, see D-04 in CLAUDE.md
  it("allows only our own site and the map tiles", async () => {
    expect(await cspOf("/")).toEqual([
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://tile.openstreetmap.de",
      "connect-src 'self' https://tile.openstreetmap.de",
      "font-src 'self'",
      "frame-src 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ]);
  });

  it("takes the tile server from the environment while the app runs", async () => {
    vi.stubEnv("NEXT_PUBLIC_MAP_TILE_URL", "https://{s}.tiles.example.org/{z}/{x}/{y}.png");
    expect(await cspOf("/")).toContain("img-src 'self' data: https://*.tiles.example.org");
  });
});

describe("Framing", () => {
  it("the sign-up form can be embedded in the domains from the settings", async () => {
    embedDomains("https://www.example.org", "https://*.example.net");
    expect((await cspOf("/embed/actions/a1")).at(-1)).toBe("frame-ancestors 'self' https://www.example.org https://*.example.net");
  });

  it("without domains, only in our own site", async () => {
    embedDomains();
    expect((await cspOf("/embed/actions/a1")).at(-1)).toBe("frame-ancestors 'self'");
  });

  it("without the settings, only in our own site", async () => {
    vi.mocked(getChapterSettings).mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await cspOf("/embed/actions/a1")).at(-1)).toBe("frame-ancestors 'self'");
  });

  it.each(["/", "/embed", "/embedded", "/embed-actions/a1", "/EMBED/actions/a1", "/login", "/manage", "/manage/actions", "/signup/embed/", "/api/actions", "/privacy"])(
    "%s can't be framed anywhere",
    async (path) => {
      embedDomains("https://www.example.org");
      expect((await cspOf(path)).at(-1)).toBe("frame-ancestors 'none'");
      expect(getChapterSettings).not.toHaveBeenCalled();
    }
  );

  it("X-Frame-Options is missing for exactly the embeddable pages", async () => {
    const rules = await nextConfig.headers!();
    const denied = rules.filter((rule) => rule.headers.some((h) => h.key === "X-Frame-Options" && h.value === "DENY"));
    expect(denied.map((rule) => rule.source)).toEqual(["/((?!embed/).*)"]);
    const source = new RegExp(`^${denied[0].source}$`);
    for (const path of ["/", "/embed", "/embedded", "/login", "/manage/actions"]) expect(path).toMatch(source);
    expect("/embed/actions/a1").not.toMatch(source);
  });
});

describe("Paths of the proxy", () => {
  it("runs for every page and API, but not for built files", () => {
    const matcher = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ["/", "/privacy", "/embed/actions/a1", "/manage/actions", "/api/actions", "/logo_white.png"]) {
      expect(path).toMatch(matcher);
    }
    expect("/_next/static/chunks/main.js").not.toMatch(matcher);
  });
});

describe("HSTS", () => {
  it("sets Strict-Transport-Security (1 year) on all routes, including /embed", async () => {
    const all = (await nextConfig.headers!()).find((route) => route.source === "/(.*)");
    const hsts = all?.headers.find((h) => h.key === "Strict-Transport-Security");
    expect(hsts?.value).toBe("max-age=31536000; includeSubDomains");
  });
});

describe("X-Powered-By", () => {
  it("does not reveal the framework (poweredByHeader: false)", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("tileSourceForCsp", () => {
  it("takes the scheme and host of the tile URL", () => {
    expect(tileSourceForCsp("https://tile.openstreetmap.de/{z}/{x}/{y}.png")).toBe(
      "https://tile.openstreetmap.de"
    );
    expect(
      tileSourceForCsp(
        "https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/x/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png"
      )
    ).toBe("https://sgx.geodatenzentrum.de");
  });

  it("turns the subdomain placeholder {s} into a wildcard host", () => {
    expect(tileSourceForCsp("https://{s}.tile.example.org/{z}/{x}/{y}.png")).toBe(
      "https://*.tile.example.org"
    );
  });

  it("rejects http and hosts that could break the CSP", () => {
    expect(() => tileSourceForCsp("http://tile.example.org/{z}/{x}/{y}.png")).toThrow();
    expect(() => tileSourceForCsp("https://a.org;script-src */{z}.png")).toThrow();
    expect(() => tileSourceForCsp("https://a.org *.evil.com/{z}.png")).toThrow();
  });
});
