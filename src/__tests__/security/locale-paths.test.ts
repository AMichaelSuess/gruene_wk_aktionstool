/**
 * Security tests: page URLs with a language prefix
 *
 * "/de/…", "/en/…" and the address without a prefix lead to the same rules:
 * who gets to the login, which role may open which page. An address without a
 * prefix is redirected on our own site, with everything it carries.
 */
import { readdirSync } from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextFetchEvent } from "next/server";
import { LOCALES, localePath, splitPath, type Locale } from "@/i18n/locales";
import { getChapterSettings } from "@/lib/chapter-settings";
import { pageRedirect } from "@/lib/roles";
import proxy from "@/proxy";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { ADMIN_SESSION, EXPERT_TEAM_A, UNKNOWN_ROLE, VOLUNTEER_SESSION } from "./helpers";

vi.mock("@/lib/auth", () => ({ auth: (handler: (req: unknown) => unknown) => handler }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

afterEach(() => {
  vi.mocked(getChapterSettings).mockResolvedValue(BERLIN_MITTE);
});

const ORIGIN = "http://localhost:3000";
type User = (typeof ADMIN_SESSION)["user"] & { platformAdmin?: boolean };

async function open(address: string, user: User | null = null, headers: Record<string, string> = {}) {
  const req = Object.assign(new NextRequest(`${ORIGIN}${address}`, { headers }), { auth: user && { user } });
  const res = await proxy(req, {} as NextFetchEvent);
  return { res, location: res.headers.get("location") };
}

/** Where someone ends up who follows all redirects, like a browser */
async function landOn(address: string, user: User | null): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const { location } = await open(address, user);
    if (!location) return address;
    expect(new URL(location).origin).toBe(ORIGIN);
    address = location.slice(ORIGIN.length);
  }
  throw new Error(`Too many redirects: ${address}`);
}

// "/manage/actions/[id]" → "/manage/actions/id-1"
const MANAGE_PAGES = readdirSync(path.join(process.cwd(), "src/app"), { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "page.tsx" && file.split(path.sep).includes("manage"))
  .map((file) => path.posix.join("/manage", path.dirname(file).split("manage")[1]).replace(/\[\w+\]/g, "id-1"));

const PEOPLE: [string, User][] = [
  ["volunteer", VOLUNTEER_SESSION.user],
  ["unknown role", UNKNOWN_ROLE.user],
  ["expert", EXPERT_TEAM_A.user],
  ["admin", ADMIN_SESSION.user],
  ["platform admin", { ...ADMIN_SESSION.user, platformAdmin: true }],
  ["person with a password from the script", { ...ADMIN_SESSION.user, mustChangePassword: true }],
];

describe("internal area", () => {
  it("finds the pages", () => {
    expect(MANAGE_PAGES.length).toBeGreaterThan(14);
    expect(MANAGE_PAGES).toContain("/manage/chapter");
  });

  it.each(LOCALES)("/%s: without a login, every page leads to the login in the same language", async (locale) => {
    for (const page of [...MANAGE_PAGES, "/manage/", "/manage/new-page"]) {
      expect(await landOn(localePath(locale, page), null), page).toBe(`/${locale}/login`);
    }
  });

  it.each(LOCALES)("/%s: every role may open the same pages as before, and stays in the language", async (locale) => {
    for (const [name, user] of PEOPLE) {
      for (const page of [...MANAGE_PAGES, "/manage/new-page"]) {
        const target = pageRedirect(user, page);
        expect((await open(localePath(locale, page), user)).location, `${name}: ${page}`).toBe(
          target && `${ORIGIN}${localePath(locale, target)}`
        );
      }
    }
  });

  it("without a prefix, everyone ends up on the same page as with one", async () => {
    for (const user of [null, ...PEOPLE.map(([, person]) => person)]) {
      for (const page of [...MANAGE_PAGES, "/manage/new-page"]) {
        expect(await landOn(page, user), page).toBe(await landOn(`/de${page}`, user));
      }
    }
  });

  it.each(["", "/de", "/en"])("prefix \"%s\": only platform admins get to the settings", async (prefix) => {
    for (const [name, user] of PEOPLE) {
      const page = splitPath(await landOn(`${prefix}/manage/chapter`, user)).path;
      expect(page === "/manage/chapter", name).toBe(name === "platform admin");
    }
  });
});

describe("addresses without a prefix", () => {
  // Emails that were sent, embedded forms, shared links and QR codes
  it.each([
    "/",
    "/?actions=c1,c2",
    "/?category=FLYERING&actions=c1%2Cc2",
    "/signup?actions=c1,c2",
    "/unsubscribe?token=a1b2%2Bc3%3D&x=%C3%A4+b",
    "/my-signups?email=mia%2Btest%40example.org",
    "/login",
    "/login?email=mia%40example.org",
    "/login/confirm",
    "/login/create-account",
    "/login/set-password",
    "/login/keep-account",
    "/privacy",
    "/imprint",
    "/embed/actions/c1?utm_source=site",
    "/manage/actions",
    "/unknown/page",
  ])("%s gets one and keeps its query string", async (address) => {
    const { res, location } = await open(address, ADMIN_SESSION.user);
    expect(location).toBe(`${ORIGIN}${address.startsWith("/?") || address === "/" ? `/de${address.slice(1)}` : `/de${address}`}`);
    // Not permanent, and not kept: the language can be another one next time
    expect(res.status).toBe(307);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  describe("lead to the best language for the visitor", () => {
    const SESSION = "authjs.session-token=x";
    const loggedIn = (locale: Locale | null) => ({ ...EXPERT_TEAM_A.user, locale });
    const languageOf = async (address: string, user: User | null, headers: Record<string, string>) =>
      splitPath(new URL((await open(address, user, headers)).location!).pathname).locale;

    // saved in the account, cookie, browser, default of the chapter → language
    it.each<[Locale | null, string | null, string | null, Locale, Locale]>([
      ["en", "de", "de", "de", "en"],
      ["de", "en", "en", "en", "de"],
      [null, "en", "de", "de", "en"],
      [null, "de", "en", "en", "de"],
      [null, null, "en-US,en;q=0.9", "de", "en"],
      [null, null, "fr-FR,fr;q=0.9", "en", "en"],
      [null, null, null, "en", "en"],
      [null, null, null, "de", "de"],
      [null, "fr", "xx", "de", "de"],
      [null, "//evil.example", "//evil.example", "de", "de"],
    ])("account %s, cookie %s, browser %s, chapter %s: %s", async (saved, cookie, browser, chapterDefault, expected) => {
      vi.mocked(getChapterSettings).mockResolvedValue({ ...BERLIN_MITTE, defaultLocale: chapterDefault });
      const cookies = [SESSION, ...(cookie ? [`language=${cookie}`] : [])].join("; ");
      const headers = { cookie: cookies, ...(browser ? { "accept-language": browser } : {}) };
      expect(await languageOf("/?actions=c1", loggedIn(saved), headers)).toBe(expected);
      // The website around an embedded form decides, not the visitor
      expect(await languageOf("/embed/actions/c1", loggedIn(saved), headers)).toBe(chapterDefault);
    });

    it("the session is only read if there is one: Auth.js would set cookies", async () => {
      expect(await languageOf("/", loggedIn("en"), {})).toBe("de");
      expect(await languageOf("/", loggedIn("en"), { cookie: "__Secure-authjs.session-token.0=x" })).toBe("en");
    });

    it("German while the settings can't be read", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(getChapterSettings).mockRejectedValue(new Error("no database"));
      expect(await languageOf("/login", null, {})).toBe("de");
      expect(await languageOf("/login", null, { "accept-language": "en" })).toBe("en");
    });
  });

  it("the redirect never leaves our own site, whatever the request says", async () => {
    for (const address of [
      "//evil.example/x",
      "/\\evil.example",
      "/https://evil.example",
      "/%2F%2Fevil.example",
      "/@evil.example",
      "/.evil.example/",
      "/?next=https://evil.example&callbackUrl=//evil.example",
      "/login?callbackUrl=https://evil.example",
      "/manage/actions?callbackUrl=https://evil.example",
    ]) {
      const { location } = await open(address, null, {
        host: "evil.example",
        "x-forwarded-host": "evil.example",
        referer: "https://evil.example/",
      });
      expect(new URL(location!).origin, address).toBe(ORIGIN);
      expect(new URL(location!).pathname, address).toMatch(/^\/de(\/|$)/);
    }
  });

  it("nothing but a language counts as a prefix", async () => {
    for (const page of ["/fr/manage/teams", "/DE/manage/teams", "/de-DE/manage/teams", "/%64e/manage/teams", "/manage/de/manage/teams"]) {
      expect(splitPath(page).locale, page).toBeNull();
      expect((await open(page)).location, page).toBe(`${ORIGIN}/de${page}`);
    }
  });

  it("a prefix always wins", async () => {
    for (const locale of LOCALES) {
      for (const page of ["/", "/privacy", "/login", "/embed/actions/c1"]) {
        const { location } = await open(localePath(locale, page), null, { "accept-language": locale === "de" ? "en" : "de" });
        expect(location, page).toBeNull();
      }
    }
  });
});

describe("what has no language", () => {
  it("the API is never redirected", async () => {
    for (const address of ["/api/actions?public=true", "/api/auth/session", "/api/actions/c1/calendar", "/api/health"]) {
      expect((await open(address)).location, address).toBeNull();
    }
  });

  it("neither is any file in public/", async () => {
    const files = readdirSync(path.join(process.cwd(), "public"), { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) {
      const address = `/${path.relative(path.join(process.cwd(), "public"), path.join(file.parentPath, file.name)).split(path.sep).map(encodeURIComponent).join("/")}`;
      expect((await open(address)).location, address).toBeNull();
    }
  });
});

describe("splitPath and localePath", () => {
  it("take the prefix off and put it back", () => {
    expect(splitPath("/de")).toEqual({ locale: "de", path: "/" });
    expect(splitPath("/en/manage/teams")).toEqual({ locale: "en", path: "/manage/teams" });
    expect(splitPath("/deutsch")).toEqual({ locale: null, path: "/deutsch" });
    expect(localePath("de", "/")).toBe("/de");
    expect(localePath("en", "/?actions=c1")).toBe("/en?actions=c1");
    expect(localePath("en", "/login#token=x")).toBe("/en/login#token=x");
  });
});
