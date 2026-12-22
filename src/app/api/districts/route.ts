import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Oeffentlich (Filter, Formulare). Admins bekommen fuer die Verwaltung
// zusaetzlich die Anzahl der Teams und Aktionen.
const ADMIN_INCLUDE = { _count: { select: { teams: true, aktionen: true } } } satisfies Prisma.WahlkreisInclude;

// Declared, because TypeScript would drop the admin list from an inferred
// return type: it has every field of the public one (see src/lib/api.ts)
type GetResponse = NextResponse<
  Prisma.WahlkreisGetPayload<object>[] | Prisma.WahlkreisGetPayload<{ include: typeof ADMIN_INCLUDE }>[]
>;

export async function GET(): Promise<GetResponse> {
  const session = await auth();
  if (session?.user.role === "ADMIN") {
    return NextResponse.json(
      await prisma.wahlkreis.findMany({ include: ADMIN_INCLUDE, orderBy: { nummer: "asc" } }),
    );
  }
  return NextResponse.json(await prisma.wahlkreis.findMany({ orderBy: { nummer: "asc" } }));
}
