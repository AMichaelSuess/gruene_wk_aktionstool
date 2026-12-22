/**
 * Sicherheitstests: Rate-Limiting
 *
 * Prüft, dass die öffentliche Anmeldungs-API vor Brute-Force-
 * und Spam-Angriffen geschützt ist.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  action: mockModel("action", "findUnique", "findMany", "create", "update", "delete", "count"),
  signup: mockModel("signup", "findMany", "create", "count"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  district: mockModel("district", "findMany"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  anmeldebestaetigungEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Rate-Limit-Map zurücksetzen, indem Modul neu geladen wird
  vi.resetModules();
});

function createAnmeldungRequest(ip: string) {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify({
      aktionIds: ["aktion-1"],
      vorname: "Max",
      nachname: "Muster",
      email: "max@test.de",
      telefon: "01711234567",
      datenschutz: true,
    }),
  });
}

describe("Rate-Limiting für öffentliche Anmeldungen", () => {
  it("Erlaubt 10 Anfragen pro IP, blockiert die 11.", async () => {
    const { POST } = await import("@/app/api/signups/route");

    // Mock: Aktion existiert und ist aktiv
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "aktion-1",
      status: "ACTIVE",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({ id: "anm-1" });

    const testIp = "192.168.1.100";

    // 10 Anfragen sollten durchgehen
    for (let i = 0; i < 10; i++) {
      const req = createAnmeldungRequest(testIp);
      const res = await POST(req);
      expect(res.status).not.toBe(429);
    }

    // 11. Anfrage muss blockiert werden
    const req = createAnmeldungRequest(testIp);
    const res = await POST(req);
    expect(res.status).toBe(429);

    const body = await jsonOf(res);
    expect(body.error).toContain("Zu viele Anfragen");
  });

  it("Unterschiedliche IPs werden unabhängig limitiert", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "aktion-1",
      status: "ACTIVE",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({ id: "anm-1" });

    // 10 Anfragen von IP A
    for (let i = 0; i < 10; i++) {
      const req = createAnmeldungRequest("10.0.0.1");
      await POST(req);
    }

    // IP B sollte trotzdem funktionieren
    const req = createAnmeldungRequest("10.0.0.2");
    const res = await POST(req);
    expect(res.status).not.toBe(429);
  });
});

describe("Honeypot-Schutz gegen Spam-Bots", () => {
  it("Anfrage mit ausgefülltem Honeypot-Feld wird still akzeptiert aber nicht verarbeitet", async () => {
    const { POST } = await import("@/app/api/signups/route");

    const req = new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": "10.0.0.50",
      },
      body: JSON.stringify({
        aktionIds: ["aktion-1"],
        vorname: "Bot",
        nachname: "Spam",
        email: "bot@spam.de",
        telefon: "00000000",
        datenschutz: true,
        honeypot: "Ich bin ein Bot",  // Honeypot ausgefüllt!
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200); // Akzeptiert, aber...

    // ...es wurde NICHTS in die Datenbank geschrieben
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
  });
});
