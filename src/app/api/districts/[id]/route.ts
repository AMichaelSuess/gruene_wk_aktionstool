import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { districtUpdateSchema } from "@/lib/validators";
import { logServerError } from "@/lib/audit";
import { ZodError } from "zod";
import { apiError, validationError } from "@/lib/api-response";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") {
    return apiError("unauthorized", 401);
  }

  try {
    const { id } = await params;
    const body = (await req.json()) as Record<string, unknown>;
    // The ID comes from the path, never from the body
    const validated = districtUpdateSchema.parse({ ...body, id });

    const district = await prisma.district.update({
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
    logServerError("PUT /api/districts/[id]", error);
    return apiError("serverError", 500);
  }
}
