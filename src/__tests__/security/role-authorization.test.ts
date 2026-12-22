/**
 * Sicherheitstests: Rollenberechtigung
 *
 * Prüft, dass EXPERT-Benutzer keinen Zugriff auf Admin-Endpunkte haben.
 * Nur ADMIN-Benutzer dürfen Benutzer, Teams und Statistiken verwalten.
 * Lesend (auf eigene Teams beschraenkt) siehe expert-sichtbarkeit.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, createJsonRequest, EXPERT_TEAM_A, ADMIN_SESSION } from "./helpers";
import { mockModel, type MockClient } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(async () => {
  vi.clearAllMocks();
  await mockAuth(EXPERT_TEAM_A); // Angemeldet als EXPERT
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

// GET /api/users und GET /api/statistics sind fuer EXPERT erlaubt, aber auf
// die eigenen Teams eingeschraenkt: siehe expert-sichtbarkeit.test.ts
describe("EXPERT darf nicht auf Admin-Benutzerverwaltung zugreifen", () => {
  it("POST /api/users → 401 für EXPERT", async () => {
    const { POST } = await import("@/app/api/users/route");
    const req = createJsonRequest("/api/users", {
      name: "Hacker",
      email: "hacker@test.de",
      password: "password123",
      role: "ADMIN",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/users/[id] → 401 für EXPERT", async () => {
    const { PUT } = await import("@/app/api/users/[id]/route");
    const req = createJsonRequest("/api/users/admin-1", { role: "ADMIN" }, "PUT");
    const res = await PUT(req, params("admin-1"));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/users/[id] → 401 für EXPERT", async () => {
    const { DELETE } = await import("@/app/api/users/[id]/route");
    const req = createRequest("/api/users/admin-1", { method: "DELETE" });
    const res = await DELETE(req, params("admin-1"));
    expect(res.status).toBe(401);
  });
});

describe("EXPERT darf Teams nur lesen", () => {
  it("GET /api/teams → EXPERT bekommt nur ID und Name, keine Zahlen", async () => {
    const { GET } = await import("@/app/api/teams/route");
    mockPrisma.team.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.team.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { id: true, name: true } })
    );
  });

  it("POST /api/teams → 401 für EXPERT", async () => {
    const { POST } = await import("@/app/api/teams/route");
    const req = createJsonRequest("/api/teams", { name: "Neues Team" });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("PUT /api/teams/[id] → 401 für EXPERT", async () => {
    const { PUT } = await import("@/app/api/teams/[id]/route");
    const req = createJsonRequest("/api/teams/team-1", { name: "Umbenannt" }, "PUT");
    const res = await PUT(req, params("team-1"));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/teams/[id] → 401 für EXPERT", async () => {
    const { DELETE } = await import("@/app/api/teams/[id]/route");
    const req = createRequest("/api/teams/team-1", { method: "DELETE" });
    const res = await DELETE(req, params("team-1"));
    expect(res.status).toBe(401);
  });
});

describe("EXPERT darf nicht auf weitere Admin-Endpunkte zugreifen", () => {
  it("GET /api/districts → EXPERT bekommt keine Zahlen", async () => {
    const { GET } = await import("@/app/api/districts/route");
    mockPrisma.district.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockPrisma.district.findMany).toHaveBeenCalledWith({ orderBy: { number: "asc" } });
  });

  it("PUT /api/districts/[id] → 401 für EXPERT", async () => {
    const { PUT } = await import("@/app/api/districts/[id]/route");
    const req = createJsonRequest("/api/districts/wk-1", { name: "Neu", number: 1 }, "PUT");
    const res = await PUT(req, params("wk-1"));
    expect(res.status).toBe(401);
  });

  it("GET /api/statistics/export → 401 für EXPERT", async () => {
    const { GET } = await import("@/app/api/statistics/export/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("DELETE /api/actions/[id] → 403 für EXPERT, nichts gelöscht", async () => {
    const { DELETE } = await import("@/app/api/actions/[id]/route");
    const req = createRequest("/api/actions/aktion-1", { method: "DELETE" });
    const res = await DELETE(req, { params: Promise.resolve({ id: "aktion-1" }) });
    expect(res.status).toBe(403);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
  });
});

describe("Ohne Login kein Zugriff auf Admin-Endpunkte", () => {
  it("GET /api/statistics/export → 401", async () => {
    await mockAuth(null);
    const stats = await import("@/app/api/statistics/export/route");
    expect((await stats.GET()).status).toBe(401);
  });

  it("GET /api/districts ist öffentlich, aber ohne Zahlen", async () => {
    await mockAuth(null);
    const { GET } = await import("@/app/api/districts/route");
    mockPrisma.district.findMany.mockResolvedValue([]);
    expect((await GET()).status).toBe(200);
    expect(mockPrisma.district.findMany).toHaveBeenCalledWith({ orderBy: { number: "asc" } });
  });
});

describe("ADMIN bekommt für die Verwaltung die Zahlen", () => {
  it("GET /api/teams und /api/districts → mit Anzahl Mitglieder/Teams und Aktionen", async () => {
    await mockAuth(ADMIN_SESSION);
    const teams = await import("@/app/api/teams/route");
    const districts = await import("@/app/api/districts/route");
    mockPrisma.team.findMany.mockResolvedValue([]);
    mockPrisma.district.findMany.mockResolvedValue([]);

    expect((await teams.GET()).status).toBe(200);
    expect((await districts.GET()).status).toBe(200);
    expect(mockPrisma.team.findMany.mock.calls[0][0]?.include?._count).toBeTruthy();
    expect(mockPrisma.district.findMany.mock.calls[0][0]?.include?._count).toBeTruthy();
  });
});
