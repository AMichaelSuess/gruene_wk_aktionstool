/**
 * Absagen und endgueltiges Loeschen einer Aktion sind getrennte Endpunkte:
 *
 * - POST /api/actions/[id]/cancel: Status CANCELLED, Absage-Mail an alle
 *   Angemeldeten. Darf, wer Zugriff auf die Aktion hat (Team oder selbst angelegt).
 * - DELETE /api/actions/[id]: loescht ohne Mails. Nur Admins – auch die eigene
 *   Aktion darf eine Expert*in so nicht loeschen.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, createRequest, ADMIN_SESSION, EXPERT_TEAM_A } from "./helpers";
import { mockModel, type MockClient, type MockRow } from "../prisma-mock";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const mockPrisma = {
  action: mockModel("action", "findUnique", "update", "delete"),
} satisfies MockClient;
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

const sendEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendEmail }));
vi.mock("@/lib/email-templates", () => ({
  cancellationEmail: vi.fn(() => ({ subject: "Abgesagt", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
}));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const OWN_ACTION = {
  id: "eigene",
  title: "Infostand",
  date: new Date("2099-01-01"),
  startTime: "10:00",
  endTime: "12:00",
  address: "Markt 1",
  contactName: "Anna",
  contactEmail: "anna@test.de",
  contactPhone: "0170 1234567",
  createdById: "expert-a",
  teams: [{ teamId: "team-a" }],
  signups: [{ email: "eins@test.de" }, { email: "zwei@test.de" }],
} satisfies MockRow<"action">;

const FOREIGN_ACTION = { ...OWN_ACTION, id: "fremde", createdById: "expert-b", teams: [{ teamId: "team-b" }] } satisfies MockRow<"action">;

async function cancelAction(id: string) {
  const { POST } = await import("@/app/api/actions/[id]/cancel/route");
  return POST(createRequest(`/api/actions/${id}/cancel`, { method: "POST" }), params(id));
}

async function deleteAction(id: string) {
  const { DELETE } = await import("@/app/api/actions/[id]/route");
  return DELETE(createRequest(`/api/actions/${id}`, { method: "DELETE" }), params(id));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("POST /api/actions/[id]/cancel", () => {
  it("ohne Login → 401, nichts geändert", async () => {
    await mockAuth(null);
    expect((await cancelAction("eigene")).status).toBe(401);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("Expert*in sagt eine Aktion des eigenen Teams ab: Status ABGESAGT, Mail an alle Angemeldeten", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await cancelAction("eigene")).status).toBe(200);
    expect(mockPrisma.action.update).toHaveBeenCalledWith({ where: { id: "eigene" }, data: { status: "CANCELLED" } });
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
    expect(sendEmail).toHaveBeenCalledTimes(2);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "eins@test.de", type: "CANCELLATION" }));
  });

  it("Expert*in eines anderen Teams → 403, nichts geändert, keine Mail", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(FOREIGN_ACTION);

    expect((await cancelAction("fremde")).status).toBe(403);
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("unbekannte Aktion → 404", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(null);
    expect((await cancelAction("gibt-es-nicht")).status).toBe(404);
  });
});

describe("DELETE /api/actions/[id]", () => {
  it("Admin löscht endgültig, ohne Mails", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await deleteAction("eigene")).status).toBe(200);
    expect(mockPrisma.action.delete).toHaveBeenCalledWith({ where: { id: "eigene" } });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("Expert*in darf auch die eigene Aktion nicht löschen → 403", async () => {
    await mockAuth(EXPERT_TEAM_A);
    mockPrisma.action.findUnique.mockResolvedValue(OWN_ACTION);

    expect((await deleteAction("eigene")).status).toBe(403);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
    expect(mockPrisma.action.update).not.toHaveBeenCalled();
  });

  it("ohne Login → 401", async () => {
    await mockAuth(null);
    expect((await deleteAction("eigene")).status).toBe(401);
    expect(mockPrisma.action.delete).not.toHaveBeenCalled();
  });

  it("unbekannte Aktion → 404", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.action.findUnique.mockResolvedValue(null);
    expect((await deleteAction("gibt-es-nicht")).status).toBe(404);
  });
});
