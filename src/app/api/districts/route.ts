import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { staffSession } from "@/lib/require-role";
import { isAdmin } from "@/lib/roles";
import { currentDb } from "@/lib/chapter-db";

// Public (filters, forms). For the administration, admins also get the
// number of teams and actions.
const ADMIN_INCLUDE = { _count: { select: { teams: true, actions: true } } } satisfies Prisma.DistrictInclude;

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<
  Prisma.DistrictGetPayload<object>[] | Prisma.DistrictGetPayload<{ include: typeof ADMIN_INCLUDE }>[]
>;

export async function GET(): Promise<GetResponse> {
  const session = await staffSession();
  const db = await currentDb();
  if (session && isAdmin(session.user)) {
    return NextResponse.json(
      await db.district.findMany({ include: ADMIN_INCLUDE, orderBy: { number: "asc" } }),
    );
  }
  return NextResponse.json(await db.district.findMany({ orderBy: { number: "asc" } }));
}
