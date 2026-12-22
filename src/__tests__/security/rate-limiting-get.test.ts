/**
 * Sicherheitstests: Rate-Limiting für öffentliche GET-Endpunkte (SEC-05)
 *
 * Prüft, dass GET /api/actions und GET /api/actions/[id]
 * vor systematischem Datenharvesting geschützt sind.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  aktion: mockModel("aktion", "findUnique", "findMany", "create", "update", "delete", "count"),
  anmeldung: mockModel("anmeldung", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  wahlkreis: mockModel("wahlkreis", "findMany"),
};
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null), // Kein angemeldeter User (public endpoint)
}));

vi.mock("@/lib/geocoding", () => ({
  geocodeAddress: vi.fn(),
}));

vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(),
}));

vi.mock("@/lib/email-templates", () => ({
  anmeldebestaetigungEmail: vi.fn(() => ({ subject: "", html: "" })),
  aenderungsEmail: vi.fn(() => ({ subject: "", html: "" })),
  absageEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Rate-Limit-Map zurücksetzen, indem Modul neu geladen wird
  vi.resetModules();
});

function createGetRequest(url: string, ip: string): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: "GET",
    headers: {
      "x-forwarded-for": ip,
    },
  });
}

describe("Rate-Limiting: GET /api/actions (SEC-05)", () => {
  it("Test 1: Erlaubt 60 Anfragen pro IP — keine 429 bei normaler Nutzung", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.aktion.findMany.mockResolvedValue([]);

    const testIp = "192.168.1.10";

    // 60 Anfragen sollten durchgehen
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", testIp);
      const res = await GET(req);
      expect(res.status).not.toBe(429);
    }
  });

  it("Test 2: Blockiert die 61. Anfrage von derselben IP mit 429 und deutschem Fehlertext", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.aktion.findMany.mockResolvedValue([]);

    const testIp = "192.168.1.20";

    // 60 Anfragen durchlassen
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", testIp);
      await GET(req);
    }

    // 61. Anfrage muss blockiert werden
    const req = createGetRequest("/api/actions", testIp);
    const res = await GET(req);
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.error).toContain("Zu viele Anfragen");
  });

  it("Test 6: Unterschiedliche IPs werden unabhängig limitiert", async () => {
    const { GET } = await import("@/app/api/actions/route");

    mockPrisma.aktion.findMany.mockResolvedValue([]);

    // 60 Anfragen von IP A durchlassen (Rate-Limit erreicht)
    for (let i = 0; i < 60; i++) {
      const req = createGetRequest("/api/actions", "10.0.0.1");
      await GET(req);
    }

    // IP B sollte trotzdem funktionieren
    const req = createGetRequest("/api/actions", "10.0.0.2");
    const res = await GET(req);
    expect(res.status).not.toBe(429);
  });
});

describe("Rate-Limiting: GET /api/actions/[id] (SEC-05)", () => {
  it("Test 3: Erlaubt 30 Anfragen pro IP — keine 429 bei normaler Nutzung", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.aktion.findUnique.mockResolvedValue({
      id: "aktion-1",
      titel: "Test Aktion",
      kategorie: "SONSTIGES",
      ansprechpersonName: "Test Person",
      wahlkreis: { id: "wk-1", name: "Mitte", nummer: 1 },
      teams: [],
      _count: { anmeldungen: 0 },
    });

    const testIp = "192.168.1.30";

    // 30 Anfragen sollten durchgehen
    for (let i = 0; i < 30; i++) {
      const req = createGetRequest("/api/actions/aktion-1", testIp);
      const res = await GET(req, { params: Promise.resolve({ id: "aktion-1" }) });
      expect(res.status).not.toBe(429);
    }
  });

  it("Test 4: Blockiert die 31. Anfrage von derselben IP mit 429 und deutschem Fehlertext", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.aktion.findUnique.mockResolvedValue({
      id: "aktion-1",
      titel: "Test Aktion",
      kategorie: "SONSTIGES",
      ansprechpersonName: "Test Person",
      wahlkreis: { id: "wk-1", name: "Mitte", nummer: 1 },
      teams: [],
      _count: { anmeldungen: 0 },
    });

    const testIp = "192.168.1.40";

    // 30 Anfragen durchlassen
    for (let i = 0; i < 30; i++) {
      const req = createGetRequest("/api/actions/aktion-1", testIp);
      await GET(req, { params: Promise.resolve({ id: "aktion-1" }) });
    }

    // 31. Anfrage muss blockiert werden
    const req = createGetRequest("/api/actions/aktion-1", testIp);
    const res = await GET(req, { params: Promise.resolve({ id: "aktion-1" }) });
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.error).toContain("Zu viele Anfragen");
  });

  it("Test 5: Rate-Limit-Fenster läuft ab — neue Anfragen werden wieder erlaubt", async () => {
    const { GET } = await import("@/app/api/actions/[id]/route");

    mockPrisma.aktion.findUnique.mockResolvedValue({
      id: "aktion-1",
      titel: "Test Aktion",
      kategorie: "SONSTIGES",
      ansprechpersonName: "Test Person",
      wahlkreis: { id: "wk-1", name: "Mitte", nummer: 1 },
      teams: [],
      _count: { anmeldungen: 0 },
    });

    const testIp = "192.168.1.50";
    const originalDateNow = Date.now;

    try {
      // Ersten Zeitpunkt setzen
      let mockTime = 1000000;
      Date.now = vi.fn(() => mockTime);

      // 30 Anfragen durchlassen (Limit erreicht)
      for (let i = 0; i < 30; i++) {
        const req = createGetRequest("/api/actions/aktion-1", testIp);
        await GET(req, { params: Promise.resolve({ id: "aktion-1" }) });
      }

      // 31. blockiert
      const req31 = createGetRequest("/api/actions/aktion-1", testIp);
      const res31 = await GET(req31, { params: Promise.resolve({ id: "aktion-1" }) });
      expect(res31.status).toBe(429);

      // Zeit 2 Minuten vorspulen (> RATE_WINDOW = 60 Sekunden)
      mockTime += 2 * 60 * 1000;

      // Jetzt sollte wieder ein Request erlaubt sein
      const reqAfterReset = createGetRequest("/api/actions/aktion-1", testIp);
      const resAfterReset = await GET(reqAfterReset, {
        params: Promise.resolve({ id: "aktion-1" }),
      });
      expect(resAfterReset.status).not.toBe(429);
    } finally {
      Date.now = originalDateNow;
    }
  });
});
