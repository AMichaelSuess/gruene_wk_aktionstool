import "next-auth";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface User {
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
    mustChangePassword?: boolean;
    platformAdmin?: boolean;
  }

  interface Session {
    user: {
      id: string;
      email: string;
      name: string;
      role: Role;
      teamIds: string[];
      /** An admin set the password: only the account page is open until it is changed */
      mustChangePassword?: boolean;
      /** Only for menu and pages: the APIs ask the database, see requirePlatformAdmin() */
      platformAdmin?: boolean;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    platformAdmin?: boolean;
    mustChangePassword?: boolean;
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
  }
}
