import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-role";
import { currentDb } from "@/lib/chapter-db";
import { isMissingRow } from "@/lib/prisma-errors";
import { districtUpdateSchema } from "@/lib/validators";
import { logServerError } from "@/lib/audit";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const db = await currentDb();

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;
    // The ID comes from the path, never from the body
    const validated = districtUpdateSchema.parse({ ...body, id });

    const district = await db.district.update({
      where: { id: validated.id },
      data: {
        name: validated.name,
        number: validated.number,
      },
    });

    return NextResponse.json(district);
  } catch (error) {
    if (error instanceof ZodError) {
      return validationError(error);
    }
    // Prisma unique constraint violation (duplicate number)
    if (
      error instanceof Error &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      return apiError("districtNumberTaken", 409);
    }
    if (isMissingRow(error)) return apiError("districtNotFound", 404);
    logServerError("PUT /api/districts/[id]", error);
    return apiError("serverError", 500);
  }
}
