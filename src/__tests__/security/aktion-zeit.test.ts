/**
 * Sicherheitstests: Anmeldungen nur für Aktionen, die noch nicht begonnen haben
 *
 * Anmeldungen für vergangene Aktionen würden der 72-h-Löschung entgehen
 * (DSGVO-Speicherfrist). Die API muss sie ablehnen – nicht nur die Oberfläche.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { hatBegonnen } from "@/lib/aktion-zeit";
import { mockModel, type MockClient } from "../prisma-mock";
import { jsonOf } from "../response";
import { NextRequest } from "next/server";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  anmeldebestaetigungEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

describe("hatBegonnen (Berliner Zeit)", () => {
  // 17.11.2026, 14:30 Uhr in Berlin (MEZ = UTC+1)
  const now = new Date("2026-11-17T13:30:00Z");

  it("Aktion morgen → noch nicht begonnen", () => {
    expect(hatBegonnen({ date: new Date("2026-11-18"), startTime: "09:00" }, now)).toBe(false);
  });

  it("heute, Start später → noch nicht begonnen", () => {
    expect(hatBegonnen({ date: new Date("2026-11-17"), startTime: "15:00" }, now)).toBe(false);
  });

  it("heute, Start genau jetzt oder früher → begonnen", () => {
    expect(hatBegonnen({ date: new Date("2026-11-17"), startTime: "14:30" }, now)).toBe(true);
    expect(hatBegonnen({ date: new Date("2026-11-17"), startTime: "10:00" }, now)).toBe(true);
  });

  it("gestern → begonnen", () => {
    expect(hatBegonnen({ date: new Date("2026-11-16"), startTime: "23:00" }, now)).toBe(true);
  });

  it("kurz nach Mitternacht Berliner Zeit zählt schon der neue Tag", () => {
    // 23:30 UTC am 17.11. = 00:30 Uhr am 18.11. in Berlin
    const nachMitternacht = new Date("2026-11-17T23:30:00Z");
    expect(hatBegonnen({ date: new Date("2026-11-17"), startTime: "20:00" }, nachMitternacht)).toBe(true);
    expect(hatBegonnen({ date: new Date("2026-11-18"), startTime: "08:00" }, nachMitternacht)).toBe(false);
  });
});

describe("POST /api/signups: vergangene Aktionen", () => {
  it("Anmeldung für eine Aktion von gestern → 'Aktion nicht verfügbar', keine Anmeldung angelegt", async () => {
    mockPrisma.action.findUnique.mockResolvedValue({
      id: "alt",
      title: "Vorbei",
      date: new Date(Date.now() - 24 * 60 * 60 * 1000),
      startTime: "10:00",
      endTime: "12:00",
      address: "A",
      contactName: "N",
      contactEmail: "n@test.de",
      contactPhone: "030",
      maxParticipants: null,
      status: "ACTIVE",
      _count: { signups: 0 },
    });

    const { POST } = await import("@/app/api/signups/route");
    const res = await POST(
      new NextRequest("http://localhost:3000/api/signups", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "10.2.0.1" },
        body: JSON.stringify({
          aktionIds: ["alt"],
          vorname: "Max",
          nachname: "Muster",
          email: "max@test.de",
          telefon: "030123456",
          datenschutz: true,
        }),
      })
    );

    const body = await jsonOf(res);
    expect(body.results).toEqual([{ aktionId: "alt", error: "Aktion nicht verfügbar" }]);
    expect(mockPrisma.signup.create).not.toHaveBeenCalled();
  });
});
