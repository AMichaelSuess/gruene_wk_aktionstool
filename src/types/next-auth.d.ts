import "next-auth";
import type { Role } from "@prisma/client";
import type { Locale } from "@/i18n/locales";

declare module "next-auth" {
  interface User {
    chapterId?: string;
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
    mustChangePassword?: boolean;
    platformAdmin?: boolean;
    locale?: Locale | null;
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
      /** Chosen on the account page; null = never. Only for addresses without a language */
      locale?: Locale | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    /** The session counts only there */
    chapterId?: string;
    locale?: Locale | null;
    platformAdmin?: boolean;
    mustChangePassword?: boolean;
    role?: Role;
    teamIds?: string[];
    sessionVersion?: number;
  }
}
