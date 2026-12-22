/**
 * Sicherheitstests: Öffentliche Anmeldung verrät keine bestehenden Anmeldungen
 *
 * Die Teilnahme an Wahlkampf-Aktionen ist eine politische Meinung (Art. 9 DSGVO).
 * Wer eine fremde E-Mail-Adresse einträgt, darf an der Antwort nicht erkennen,
 * ob diese Person schon für eine Aktion angemeldet ist.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";

const mockPrisma = {
  action: mockModel("action", "findUnique"),
  signup: mockModel("signup", "create", "findUnique"),
} satisfies MockClient;

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

const ACTION = {
  title: "Infotisch",
  date: new Date("2099-12-01"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Alexanderplatz 1",
  contactName: "Lara Test",
  contactEmail: "lara@test.de",
  contactPhone: "030123456",
  maxParticipants: null,
  status: "ACTIVE",
  _count: { signups: 0 },
} satisfies MockRow<"action">;

function signup(actionIds: string[], ip: string) {
  return new NextRequest("http://localhost:3000/api/signups", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({
      actionIds,
      firstName: "Max",
      lastName: "Muster",
      email: "ziel@example.org",
      phone: "030123456",
      privacy: true,
    }),
  });
}

const uniqueError = () => new Error("Unique constraint failed on the fields: (`aktionId`,`email`)");

beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  mockPrisma.action.findUnique.mockImplementation(({ where }) =>
    Promise.resolve({ id: where.id, ...ACTION })
  );
});

describe("Öffentliche Anmeldung: keine Auskunft über bestehende Anmeldungen", () => {
  it("Doppelte Anmeldung liefert dieselbe Antwort wie eine neue Anmeldung", async () => {
    const { POST } = await import("@/app/api/signups/route");

    mockPrisma.signup.create.mockResolvedValueOnce({});
    const fresh = await POST(signup(["aktion-1"], "10.0.0.1"));

    mockPrisma.signup.create.mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "alt" });
    const duplicate = await POST(signup(["aktion-1"], "10.0.0.2"));

    expect(duplicate.status).toBe(fresh.status);
    expect(await jsonOf(duplicate)).toEqual(await jsonOf(fresh));
  });

  it("Nur doppelte Anmeldungen → keine E-Mail", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");

    mockPrisma.signup.create.mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "alt" });
    await POST(signup(["aktion-1"], "10.0.0.3"));

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("Neue + bestehende Anmeldung → eine E-Mail mit beiden Aktionen und dem bestehenden Abmelde-Token", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    const { signupConfirmationEmail } = await import("@/lib/email-templates");

    mockPrisma.signup.create
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(uniqueError());
    mockPrisma.signup.findUnique.mockResolvedValueOnce({ cancelToken: "alt" });

    const res = await POST(signup(["aktion-neu", "aktion-alt"], "10.0.0.4"));
    const body = await jsonOf(res);

    expect(body.results).toEqual([
      { actionId: "aktion-neu", success: true },
      { actionId: "aktion-alt", success: true },
    ]);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [, , actions, tokens] = vi.mocked(signupConfirmationEmail).mock.calls[0];
    expect(actions).toHaveLength(2);
    expect(tokens?.[1]).toBe("alt");
  });

  it("Antwort wartet nicht auf den Mailversand (Antwortzeit verraet nichts)", async () => {
    const { POST } = await import("@/app/api/signups/route");
    const { sendEmail } = await import("@/lib/email");
    const { after } = await import("next/server");

    // Ein Mailserver, der nie antwortet: die Antwort muss trotzdem kommen
    vi.mocked(sendEmail).mockReturnValueOnce(new Promise(() => {}));
    mockPrisma.signup.create.mockResolvedValueOnce({});

    const res = await POST(signup(["aktion-1"], "10.0.0.5"));

    expect(res.status).toBe(200);
    expect(after).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("Versand laeuft ueber after(), nicht direkt im Handler", async () => {
    const { readFileSync } = await import("fs");
    const source = readFileSync("src/app/api/signups/route.ts", "utf8");
    expect(source).not.toMatch(/await sendEmail\(/);
    expect(source).toMatch(/after\(\s*\(\)\s*=>\s*\n?\s*sendEmail\(/);
  });
});

