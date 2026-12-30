/** Prisma's error for changing or deleting a row that doesn't exist (in this chapter) */
export function isMissingRow(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "P2025";
}

/** Prisma's error for a value that has to be unique and already exists */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "P2002";
}
