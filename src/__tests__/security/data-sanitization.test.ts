/**
 * Security tests: data sanitization
 *
 * Checks that sensitive data (passwords) never appears in API responses
 * and that public endpoints do not leak personal data.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mockAuth, ADMIN_SESSION, EXPERT_TEAM_A, createJsonRequest, createRequest } from "./helpers";
import { mockModel, type MockRow, type MockClient } from "../prisma-mock";
import { NextRequest } from "next/server";
import { jsonOf } from "../response";
import { field } from "../fields";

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

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/geocoding", () => ({ geocodeAddress: vi.fn() }));
vi.mock("@/lib/email-templates", () => ({
  signupConfirmationEmail: vi.fn(() => ({ subject: "", html: "" })),
  changeEmail: vi.fn(() => ({ subject: "", html: "" })),
  cancellationEmail: vi.fn(() => ({ subject: "", html: "" })),
}));

vi.mock("bcryptjs", () => ({
  default: {
    hash: vi.fn(() => "$2a$12$hashedpassword"),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Passwords are never exposed in responses", () => {
  it("GET /api/users → passwords removed", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: "user-1",
        firstName: "Max",
        lastName: "Muster",
        email: "max@test.de",
        password: "$2a$12$secretHash",
        role: "ADMIN",
        active: true,
        teams: [{ team: { id: "team-1", name: "Team 1" } }],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const { GET } = await import("@/app/api/users/route");
    const res = await GET(createRequest("/api/users"));
    const data = await jsonOf(res);

    expect(res.status).toBe(200);
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ name: "Max Muster", firstName: "Max", lastName: "Muster" });
    expect(data[0]).not.toHaveProperty(field<MockRow<"user">>("password"));
    expect(JSON.stringify(data)).not.toContain("secretHash");
  });

  it("POST /api/users → password not in the response", async () => {
    await mockAuth(ADMIN_SESSION);

    mockPrisma.user.findUnique.mockResolvedValue(null); // No existing user
    mockPrisma.team.count.mockResolvedValue(1);
    mockPrisma.user.create.mockResolvedValue({
      id: "new-user",
      firstName: "Neue",
      lastName: "Person",
      email: "new@test.de",
      password: "$2a$12$newHash",
      role: "EXPERT",
      active: true,
      teams: [{ team: { id: "team-1", name: "Team 1" } }],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const { POST } = await import("@/app/api/users/route");
    const req = createJsonRequest("/api/users", {
      firstName: "Neue",
      lastName: "Person",
      email: "new@test.de",
      role: "EXPERT",
      teamIds: ["team-1"],
    });

    const res = await POST(req);
    const data = await jsonOf(res);

    expect(res.status).toBe(201);
    expect(data).not.toHaveProperty(field<MockRow<"user">>("password"));
    expect(JSON.stringify(data)).not.toContain("newHash");
  });

  it("PUT /api/users → password not in the response", async () => {
    await mockAuth(ADMIN_SESSION);
    mockPrisma.user.findUnique.mockResolvedValue({ email: "max@test.de", role: "ADMIN", active: true });

    mockPrisma.user.update.mockResolvedValue({
      id: "user-1",
      firstName: "Geändert",
      email: "max@test.de",
      password: "$2a$12$updatedHash",
      role: "ADMIN",
      active: true,
      teams: [{ team: { id: "team-1", name: "Team 1" } }],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const { PUT } = await import("@/app/api/users/[id]/route");
    const req = createJsonRequest("/api/users/user-1", { firstName: "Geändert" }, "PUT");
    const res = await PUT(req, { params: Promise.resolve({ id: "user-1" }) });
    const data = await jsonOf(res);

    expect(res.status).toBe(200);
    expect(data).not.toHaveProperty(field<MockRow<"user">>("password"));
    expect(JSON.stringify(data)).not.toContain("updatedHash");
  });
});

describe("Public endpoints do not leak personal data", () => {
  it("GET /api/actions (public) → contains no signup data", async () => {
    await mockAuth(null); // Not authenticated

    const mockActions = [
      {
        id: "action-1",
        title: "Haustürwahlkampf",
        description: "Test",
        // Future date, because past actions are hidden from the public
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        startTime: "10:00",
        endTime: "12:00",
        address: "Musterstr. 1",
        status: "ACTIVE",
        district: { id: "district-1", name: "Wahlkreis 1", number: 1 },
        teams: [{ team: { id: "team-1", name: "Team 1" } }],
        _count: { signups: 5 },
        // Personal data that should NOT be exposed:
        contactName: "Kontakt Person",
        contactEmail: "contact@gruene.de",
        contactPhone: "030123456",
      },
    ] satisfies MockRow<"action">[];

    mockPrisma.action.findMany.mockResolvedValue(mockActions);

    const { GET } = await import("@/app/api/actions/route");
    const req = new NextRequest("http://localhost:3000/api/actions");
    const res = await GET(req);
    const data = await jsonOf(res);

    expect(res.status).toBe(200);
    expect(data).toHaveLength(1);

    // Signup data (firstName, lastName, email, phone) must NOT be included
    const responseText = JSON.stringify(data);
    expect(responseText).not.toContain(field<MockRow<"signup">>("firstName"));
    expect(responseText).not.toContain(field<MockRow<"signup">>("lastName"));
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("signups"));

    // The contact's details and internal user IDs are not public
    expect(data[0].contactName).toBe("K.P.");
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("contactEmail"));
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("contactPhone"));
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("createdById"));
  });

  it("GET /api/actions?public=true (logged in) → no contact details of the contact", async () => {
    await mockAuth(EXPERT_TEAM_A);

    mockPrisma.action.findMany.mockResolvedValue([
      {
        id: "action-1",
        title: "Haustürwahlkampf",
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        startTime: "10:00",
        status: "ACTIVE",
        teams: [],
        _count: { signups: 0 },
        createdById: "user-1",
        contactName: "Kontakt Person",
        contactEmail: "contact@gruene.de",
        contactPhone: "030123456",
      },
    ]);

    const { GET } = await import("@/app/api/actions/route");
    const res = await GET(new NextRequest("http://localhost:3000/api/actions?public=true"));
    const data = await jsonOf(res);

    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("contactEmail"));
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("contactPhone"));
    expect(data[0]).not.toHaveProperty(field<MockRow<"action">>("createdById"));
  });

  it("GET /api/actions/[id] (public) → no contact details and no user ID", async () => {
    await mockAuth(null);

    mockPrisma.action.findUnique.mockResolvedValue({
      id: "action-1",
      title: "Haustürwahlkampf",
      teams: [],
      _count: { signups: 0 },
      createdById: "user-1",
      contactName: "Kontakt Person",
      contactEmail: "contact@gruene.de",
      contactPhone: "030123456",
    });

    const { GET } = await import("@/app/api/actions/[id]/route");
    const res = await GET(new NextRequest("http://localhost:3000/api/actions/action-1"), {
      params: Promise.resolve({ id: "action-1" }),
    });
    const data = await jsonOf(res);

    expect(res.status).toBe(200);
    expect(data.contactName).toBe("K.P.");
    expect(data).not.toHaveProperty(field<MockRow<"action">>("contactEmail"));
    expect(data).not.toHaveProperty(field<MockRow<"action">>("contactPhone"));
    expect(data).not.toHaveProperty(field<MockRow<"action">>("createdById"));
  });
});
