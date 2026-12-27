import "next-auth";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface User {
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
  }

  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      teamIds: string[];
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
  }
}
