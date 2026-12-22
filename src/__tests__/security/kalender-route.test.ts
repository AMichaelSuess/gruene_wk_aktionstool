/**
 * Kalendereinträge: öffentliche Routen und Anhang der Bestätigungs-E-Mail
 *
 * Die öffentliche .ics-Datei darf nicht mehr verraten als die Aktionsliste
 * (keine Kontaktdaten der Ansprechperson). Beide Routen sind wie die anderen
 * öffentlichen GET-Endpunkte begrenzt (SEC-05).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Prisma } from "@prisma/client";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { fields } from "../fields";
import { NextRequest } from "next/server";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
} satisfies MockClient;

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
// after() läuft in Tests ohne Request-Kontext nicht: sofort ausführen
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => unknown) => fn(),
}));

const ACTION = {
  id: "aktion-1",
  title: "Infostand am Markt",
  description: "Flyer liegen bereit.",
  date: new Date("2099-12-10T00:00:00.000Z"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1",
  latitude: null,
  longitude: null,
  status: "ACTIVE",
  updatedAt: new Date("2099-11-01T00:00:00.000Z"),
} satisfies MockRow<"action">;

const CONTACT = {
  contactName: "Lara Test",
  contactEmail: "lara@test.de",
  contactPhone: "030123456",
} satisfies MockRow<"action">;

function get(url: string, ip = "10.1.0.1") {
  return new NextRequest(`http://localhost:3000${url}`, { headers: { "x-forwarded-for": ip } });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

describe("GET /api/actions/[id]/calendar", () => {
  it("liefert eine .ics-Datei zum Herunterladen", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/route");
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);

    const res = await GET(get("/api/actions/aktion-1/calendar"), params("aktion-1"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="2099-12-10-infostand-am-markt.ics"'
    );
    const body = await res.text();
    expect(body).toContain("BEGIN:VEVENT");
    expect(body).toContain("DTSTART:20991210T090000Z");
  });

  it("fragt keine Kontaktdaten aus der Datenbank ab", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/route");
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);

    await GET(get("/api/actions/aktion-1/calendar"), params("aktion-1"));

    const { select } = mockPrisma.action.findUnique.mock.calls[0][0];
    for (const name of fields<Prisma.ActionSelect>(
      "contactEmail",
      "contactPhone",
      "contactName",
      "createdById"
    )) {
      expect(select).not.toHaveProperty(name);
    }
  });

  it("unbekannte Aktion: 404", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/route");
    mockPrisma.action.findUnique.mockResolvedValue(null);

    const res = await GET(get("/api/actions/gibts-nicht/calendar"), params("gibts-nicht"));
    expect(res.status).toBe(404);
  });

  it("begrenzt auf 30 Anfragen pro Minute und IP", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/route");
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);

    for (let i = 0; i < 30; i++) {
      const res = await GET(get("/api/actions/aktion-1/calendar", "10.1.0.2"), params("aktion-1"));
      expect(res.status).toBe(200);
    }
    const res = await GET(get("/api/actions/aktion-1/calendar", "10.1.0.2"), params("aktion-1"));
    expect(res.status).toBe(429);
  });
});

describe("GET /api/actions/[id]/calendar/google", () => {
  it("leitet zu Google Kalender weiter", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/google/route");
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);

    const res = await GET(get("/api/actions/aktion-1/calendar/google"), params("aktion-1"));

    expect(res.status).toBe(302);
    const target = new URL(res.headers.get("Location")!);
    expect(target.origin).toBe("https://calendar.google.com");
    expect(target.searchParams.get("text")).toBe("Infostand am Markt");
  });

  it("unbekannte Aktion: 404", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/google/route");
    mockPrisma.action.findUnique.mockResolvedValue(null);

    const res = await GET(get("/api/actions/x/calendar/google"), params("x"));
    expect(res.status).toBe(404);
  });

  it("begrenzt auf 30 Anfragen pro Minute und IP", async () => {
    const { GET } = await import("@/app/api/actions/[id]/calendar/google/route");
    mockPrisma.action.findUnique.mockResolvedValue(ACTION);

    for (let i = 0; i < 30; i++) {
      await GET(get("/api/actions/aktion-1/calendar/google", "10.1.0.3"), params("aktion-1"));
    }
    const res = await GET(get("/api/actions/aktion-1/calendar/google", "10.1.0.3"), params("aktion-1"));
    expect(res.status).toBe(429);
  });
});

describe("Bestätigungs-E-Mail", () => {
  function signup(actionIds: string[]) {
    return new NextRequest("http://localhost:3000/api/signups", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "10.1.0.9" },
      body: JSON.stringify({
        actionIds,
        firstName: "Max",
        lastName: "Muster",
        email: "max@example.org",
        phone: "030123456",
        privacy: true,
      }),
    });
  }

  it("hängt je Aktion eine .ics-Datei an, mit Kontaktdaten der Ansprechperson", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    mockPrisma.action.findUnique.mockImplementation(({ where }) =>
      Promise.resolve({
        ...ACTION,
        ...CONTACT,
        id: where.id,
        title: `Aktion ${where.id}`,
        maxParticipants: null,
        _count: { signups: 0 },
      })
    );
    mockPrisma.signup.create.mockResolvedValue({});

    const res = await POST(signup(["a1", "a2"]));
    expect(res.status).toBe(200);

    expect(sendEmail).toHaveBeenCalledTimes(1);
    const { attachments, html } = vi.mocked(sendEmail).mock.calls[0][0];
    expect(attachments).toHaveLength(2);
    expect(attachments!.map((a) => a.filename)).toEqual([
      "2099-12-10-aktion-a1.ics",
      "2099-12-10-aktion-a2.ics",
    ]);
    expect(attachments![0].contentType).toContain("text/calendar");
    expect(attachments![0].content).toContain("UID:a1@");
    expect(attachments![0].content.replace(/\r\n /g, "")).toContain("lara@test.de");
    // Links in den Karten der E-Mail
    expect(html).toContain("/api/actions/a1/calendar");
    expect(html).toContain("/api/actions/a2/calendar/google");
  });

  it("Kalenderdatei kaputt: Anmeldung und E-Mail gehen trotzdem durch, ohne Anhang", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.action.findUnique.mockResolvedValue({
      ...ACTION,
      ...CONTACT,
      startTime: "kaputt",
      maxParticipants: null,
      _count: { signups: 0 },
    });
    mockPrisma.signup.create.mockResolvedValue({});

    const res = await POST(signup(["a1"]));

    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].attachments).toBeUndefined();
    errors.mockRestore();
  });
});
