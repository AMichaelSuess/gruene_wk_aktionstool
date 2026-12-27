/**
 * Security tests: size limit and rate limit for public write endpoints
 *
 * Every endpoint that accepts a request body without login must reject
 * bodies that are too large before reading them completely (otherwise anyone
 * can fill the memory of the single container). When a new public
 * POST/PUT/PATCH endpoint is added, it belongs in PUBLIC_ROUTES.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { NextRequest } from "next/server";
import { mockModel, type MockClient } from "../prisma-mock";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "findUnique", "findMany", "create", "delete"),
  emailLog: mockModel("emailLog", "create"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
});

interface PublicRoute {
  name: string;
  file: string;
  load: () => Promise<{ POST: (req: NextRequest) => Promise<Response> }>;
  limitBytes: number;
  rateLimitPerMinute?: number;
}

const PUBLIC_ROUTES: PublicRoute[] = [
  {
    name: "POST /api/signups",
    file: "signups/route.ts",
    load: () => import("@/app/api/signups/route"),
    limitBytes: 32 * 1024,
  },
  {
    name: "POST /api/signups/unsubscribe",
    file: "signups/unsubscribe/route.ts",
    load: () => import("@/app/api/signups/unsubscribe/route"),
    limitBytes: 1024,
    rateLimitPerMinute: 20,
  },
  {
    name: "POST /api/signups/lookup",
    file: "signups/lookup/route.ts",
    load: () => import("@/app/api/signups/lookup/route"),
    limitBytes: 1024,
    rateLimitPerMinute: 20,
  },
  {
    name: "POST /api/signups/send-overview",
    file: "signups/send-overview/route.ts",
    load: () => import("@/app/api/signups/send-overview/route"),
    limitBytes: 1024,
    rateLimitPerMinute: 5,
  },
];

let ipCounter = 0;
function request(url: string, body: string, headers: Record<string, string> = {}) {
  ipCounter++;
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `198.51.100.${ipCounter}`,
      ...headers,
    },
    body,
  });
}

describe.each(PUBLIC_ROUTES)("$name", (route) => {
  const url = "http://localhost/api/" + route.file.replace(/\/?route\.ts$/, "");

  it("body over the limit → 413", async () => {
    const { POST } = await route.load();
    const body = JSON.stringify({ token: "a".repeat(route.limitBytes) });
    const res = await POST(request(url, body));
    expect(res.status).toBe(413);
  });

  it("Content-Length over the limit → 413 before reading", async () => {
    const { POST } = await route.load();
    const res = await POST(
      request(url, "{}", { "content-length": String(50 * 1024 * 1024) })
    );
    expect(res.status).toBe(413);
  });

  if (route.rateLimitPerMinute) {
    it(`more than ${route.rateLimitPerMinute} requests per minute from one IP → 429`, async () => {
      const { POST } = await route.load();
      const ip = "203.0.113.77";
      let last: Response | undefined;
      for (let i = 0; i <= route.rateLimitPerMinute!; i++) {
        last = await POST(request(url, "{}", { "x-forwarded-for": ip }));
      }
      expect(last!.status).toBe(429);
    });
  }
});

describe("My signups by email", () => {
  it("POST with the address in the body sends the overview to exactly that address", async () => {
    const { sendEmail } = await import("@/lib/email");
    mockPrisma.signup.findMany.mockResolvedValue([]);
    const { POST } = await import("@/app/api/signups/send-overview/route");

    const res = await POST(
      request("http://localhost/api/signups/send-overview", JSON.stringify({ email: " Max@Example.org " }))
    );

    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "max@example.org" }));
  });

  it("no GET anymore – the address does not belong in the URL", async () => {
    const mod = await import("@/app/api/signups/send-overview/route");
    expect("GET" in mod).toBe(false);
  });
});

describe("Public API routes read bodies only up to a limit", () => {
  it("no route without a login check uses req.json() or req.formData()", () => {
    const apiDir = path.join(process.cwd(), "src/app/api");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry === "route.ts") files.push(full);
      }
    };
    walk(apiDir);

    const offenders = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      const readsBody = /\b(req|request)\.(json|formData|text|arrayBuffer)\(\)/.test(source);
      const requiresLogin = /\bawait require(User|Staff|Admin)\(\)/.test(source) || /isCronAuthorized\(/.test(source);
      // The login requirement comes before reading the body; without it, readJsonLimited is needed
      return readsBody && !requiresLogin;
    });

    expect(offenders.map((f) => path.relative(apiDir, f))).toEqual([]);
  });
});
