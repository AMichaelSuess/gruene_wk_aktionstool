/**
 * Sicherheitstests: cancelToken-Generierung und Selbstabmeldung
 *
 * Prüft, dass:
 * - cancelToken korrekt generiert wird (64-char hex)
 * - cancelToken nicht in der API-Response erscheint
 * - der Abmelde-Link (GET) nichts löscht, sondern zur Bestätigungsseite führt
 * - erst die Bestätigung (POST) die Anmeldung löscht
 * - Abmeldung einen EmailLog-Eintrag mit typ ABMELDUNG erstellt
 * - Ungültige/fehlende Token zu einem Fehler führen
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockRow } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { field } from "../fields";

const mockPrisma = {
  aktion: mockModel("aktion", "findUnique", "findMany", "create", "update", "delete", "count"),
  anmeldung: mockModel("anmeldung", "findUnique", "findMany", "create", "update", "delete", "count"),
  emailLog: mockModel("emailLog", "create", "findMany"),
  user: mockModel("user", "findMany", "findUnique", "create", "update", "delete", "count"),
  team: mockModel("team", "findMany", "findUnique", "create", "delete", "count"),
  wahlkreis: mockModel("wahlkreis", "findMany"),
};
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  anmeldebestaetigungEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

const VALID_AKTION = {
  id: "aktion-1",
  titel: "Infotisch Mitte",
  datum: new Date("2099-04-01"),
  startzeit: "10:00",
  endzeit: "14:00",
  adresse: "Alexanderplatz 1, Berlin",
  ansprechpersonName: "Lara Test",
  ansprechpersonEmail: "lara@test.de",
  ansprechpersonTelefon: "030123456",
  kategorie: "SONSTIGES",
  status: "AKTIV",
  maxTeilnehmer: null,
  _count: { anmeldungen: 0 },
} satisfies MockRow<"aktion">;

const VALID_ANMELDUNG_BODY = {
  aktionIds: ["aktion-1"],
  vorname: "Max",
  nachname: "Muster",
  email: "max@test.de",
  telefon: "01711234567",
  datenschutz: true,
};

function createAnmeldungRequest() {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": "10.0.0.1",
    },
    body: JSON.stringify(VALID_ANMELDUNG_BODY),
  });
}

describe("cancelToken-Generierung (POST /api/signups)", () => {
  it("Erstellt Anmeldung mit 64-char Hex cancelToken", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.aktion.findUnique.mockResolvedValue(VALID_AKTION);
    mockPrisma.anmeldung.create.mockResolvedValue({ id: "anm-1" });

    const req = createAnmeldungRequest();
    await POST(req);

    expect(mockPrisma.anmeldung.create).toHaveBeenCalledOnce();
    const callArgs = mockPrisma.anmeldung.create.mock.calls[0][0];
    expect(callArgs.data.cancelToken).toMatch(/^[a-f0-9]{64}$/);
  });

  it("cancelToken erscheint nicht im Response-Body", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.aktion.findUnique.mockResolvedValue(VALID_AKTION);
    mockPrisma.anmeldung.create.mockResolvedValue({ id: "anm-1" });

    const req = createAnmeldungRequest();
    const res = await POST(req);
    const body = await jsonOf(res);
    const bodyStr = JSON.stringify(body);

    expect(bodyStr).not.toContain(field<MockRow<"anmeldung">>("cancelToken"));
    // Also check token value doesn't appear (it's random, but verify the key is absent)
    expect(body).not.toHaveProperty(field<MockRow<"anmeldung">>("cancelToken"));
  });
});

// ─── Selbstabmeldung ────────────────────────────────────────────────────────

function createAbmeldenPost(body: unknown, path = "/api/signups/unsubscribe") {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Selbstabmeldung: Link aus der E-Mail ändert nichts", () => {
  // Mail-Scanner (z. B. Outlook Safe Links) öffnen jeden Link einer E-Mail.
  // Der Link führt deshalb auf die Bestätigungsseite; erst ihr Knopf meldet ab.
  it("Link in der Bestätigungsmail zeigt auf die Seite, nicht auf die API", async () => {
    // Die Datei mockt die Templates fuer die Handler-Tests; hier zaehlt das echte
    const { anmeldebestaetigungEmail } =
      await vi.importActual<typeof import("@/lib/email-templates")>("@/lib/email-templates");
    const { html } = anmeldebestaetigungEmail(
      "Erika",
      "erika@example.org",
      [
        {
          titel: "Infostand",
          datum: new Date("2099-01-01"),
          startzeit: "10:00",
          endzeit: "12:00",
          adresse: "Markt 1",
          ansprechpersonName: "Anna",
          ansprechpersonEmail: "anna@example.org",
          ansprechpersonTelefon: "0170 1234567",
        },
      ],
      ["abc123valid"]
    );

    expect(html).toMatch(/href="[^"]*\/unsubscribe\?token=abc123valid"/);
    expect(html).not.toContain("/api/signups/unsubscribe");
  });

  it("Die Abmelde-API nimmt keine GET-Anfragen an", async () => {
    const route = await import("@/app/api/signups/unsubscribe/route");
    expect(route).not.toHaveProperty("GET");
  });
});

describe("Selbstabmeldung: Bestätigung per Knopf (POST)", () => {
  const MOCK_ANMELDUNG = {
    id: "anm-1",
    aktionId: "aktion-1",
    vorname: "Max",
    nachname: "Muster",
    email: "max@test.de",
  };

  it("Gültiger Token: löscht Anmeldung und legt EmailLog ABMELDUNG an", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");

    mockPrisma.anmeldung.findUnique.mockResolvedValue(MOCK_ANMELDUNG);
    mockPrisma.anmeldung.delete.mockResolvedValue(MOCK_ANMELDUNG);
    mockPrisma.emailLog.create.mockResolvedValue({ id: "log-1" });

    const res = await POST(createAbmeldenPost({ token: "abc123valid" }));

    expect(res.status).toBe(200);
    expect(mockPrisma.anmeldung.delete).toHaveBeenCalledWith({ where: { cancelToken: "abc123valid" } });
    const logArgs = mockPrisma.emailLog.create.mock.calls[0][0];
    expect(logArgs.data.typ).toBe("ABMELDUNG");
    expect(logArgs.data.empfaengerEmail).toBe("max@test.de");
    expect(logArgs.data.aktionId).toBe("aktion-1");
  });

  it("Ungültiger Token → 404, nichts gelöscht", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");

    mockPrisma.anmeldung.findUnique.mockResolvedValue(null);

    const res = await POST(createAbmeldenPost({ token: "invalid-token-xyz" }));

    expect(res.status).toBe(404);
    expect(mockPrisma.anmeldung.delete).not.toHaveBeenCalled();
  });

  it("Fehlender Token → 400", async () => {
    const { POST } = await import("@/app/api/signups/unsubscribe/route");
    const res = await POST(createAbmeldenPost({}));
    expect(res.status).toBe(400);
  });
});

describe("Selbstabmeldung: Aktions-Info für die Bestätigungsseite", () => {
  it("liefert nur Titel, Datum und Startzeit – keine persönlichen Daten", async () => {
    const { POST } = await import("@/app/api/signups/lookup/route");

    mockPrisma.anmeldung.findUnique.mockResolvedValue({
      aktion: { titel: "Infotisch", datum: new Date("2099-04-01T00:00:00.000Z"), startzeit: "10:00" },
    });

    const res = await POST(createAbmeldenPost({ token: "abc" }, "/api/signups/lookup"));
    expect(res.status).toBe(200);
    expect(await jsonOf(res)).toEqual({ titel: "Infotisch", datum: "2099-04-01T00:00:00.000Z", startzeit: "10:00" });

    const args = mockPrisma.anmeldung.findUnique.mock.calls[0][0];
    expect(args.select).toEqual({ aktion: { select: { titel: true, datum: true, startzeit: true } } });
    expect(mockPrisma.anmeldung.delete).not.toHaveBeenCalled();
  });

  it("Ungültiger Token → 404", async () => {
    const { POST } = await import("@/app/api/signups/lookup/route");
    mockPrisma.anmeldung.findUnique.mockResolvedValue(null);

    const res = await POST(createAbmeldenPost({ token: "x" }, "/api/signups/lookup"));
    expect(res.status).toBe(404);
  });
});
