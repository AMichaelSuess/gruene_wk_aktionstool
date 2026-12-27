import type { Mock } from "vitest";
import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";
import type { Session } from "next-auth";

// The session the app puts into the JWT (src/lib/auth.ts), without the expiry
export interface MockSession {
  user: Session["user"];
}

// Predefined test sessions
export const ADMIN_SESSION: MockSession = {
  user: {
    id: "admin-1",
    name: "Admin User",
    email: "admin@test.de",
    role: "ADMIN",
    teamIds: [],
  },
};

export const EXPERT_TEAM_A: MockSession = {
  user: {
    id: "expert-a",
    name: "Expert A",
    email: "expert-a@test.de",
    role: "EXPERT",
    teamIds: ["team-a"],
  },
};

export const EXPERT_TEAM_B: MockSession = {
  user: {
    id: "expert-b",
    name: "Expert B",
    email: "expert-b@test.de",
    role: "EXPERT",
    teamIds: ["team-b"],
  },
};

export const EXPERT_WITHOUT_TEAM: MockSession = {
  user: {
    id: "expert-without-team",
    name: "Expert ohne Team",
    email: "expert-without-team@test.de",
    role: "EXPERT",
    teamIds: [],
  },
};

// Teams left over from an earlier time as expert must not open anything
export const VOLUNTEER_SESSION: MockSession = {
  user: {
    id: "volunteer-1",
    name: "Volunteer",
    email: "volunteer@test.de",
    role: "VOLUNTEER",
    teamIds: ["team-a"],
  },
};

// A role the app doesn't know, e.g. from a newer version. It must never get
// staff or admin data. The team is left over from an earlier time as expert.
export const UNKNOWN_ROLE: MockSession = {
  user: {
    id: "unknown-role",
    name: "Unknown Role",
    email: "unknown-role@test.de",
    role: "UNKNOWN" as string as Role,
    teamIds: ["team-a"],
  },
};

// Helper: set the auth() mock
// Must be async because we use a dynamic import (path alias)
export async function mockAuth(session: MockSession | null) {
  const { auth } = await import("@/lib/auth");
  // auth() is overloaded (session, middleware, route wrapper); the routes
  // use the plain call that resolves to the session
  (auth as unknown as Mock<() => Promise<MockSession | null>>).mockResolvedValue(session);
}

// A request as route handlers receive it
export function createRequest(url: string, options?: ConstructorParameters<typeof NextRequest>[1]): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, options);
}

// A request with a JSON body
export function createJsonRequest(url: string, body: unknown, method = "POST"): NextRequest {
  return new NextRequest(`http://localhost:3000${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
