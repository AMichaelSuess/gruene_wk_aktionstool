/** Prisma's error for changing or deleting a row that doesn't exist (in this chapter) */
export function isMissingRow(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "P2025";
}
