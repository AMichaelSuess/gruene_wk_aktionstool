/**
 * Health endpoint /api/health
 *
 * Queried by Coolify without authentication, so it must not reveal
 * any internals (error messages, connection details).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { jsonOf } from "../response";

vi.mock("@/lib/db", () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));

const queryRaw = vi.mocked(prisma.$queryRaw);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("health endpoint", () => {
  it("database reachable → 200", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    const { GET } = await import("@/app/api/health/route");

    const res = await GET();

    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ status: "ok" });
  });

  it("database unreachable → 503 without error details", async () => {
    queryRaw.mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.5:5432 password=geheim"));
    const { GET } = await import("@/app/api/health/route");

    const res = await GET();

    expect(res.status).toBe(503);
    expect(await jsonOf(res)).toEqual({ status: "error" });
  });
});
