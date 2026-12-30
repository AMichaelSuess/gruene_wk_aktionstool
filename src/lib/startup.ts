/**
 * What the server does with the chapters before it answers requests
 * (src/instrumentation-node.ts): fill in the first one on the first start, and
 * check that nothing is missing.
 */
import type { PrismaClient } from "@prisma/client";
import { missingSettings, SETTINGS_TO_CHECK } from "@/lib/chapter-schema";
import { fillFirstChapter, importFirstHostname } from "@/lib/first-chapter";

interface Prepared {
  /** Any of these must stop a production server */
  problems: string[];
  /** For the log */
  notes: string[];
}

// Only these: prisma/check-settings.ts runs before the migrations, when a new column doesn't exist yet
const COLUMNS = Object.fromEntries(SETTINGS_TO_CHECK.map((field) => [field, true])) as Record<(typeof SETTINGS_TO_CHECK)[number], true>;

/** Chapters that are open although a setting is missing: nobody could reach them, and their emails would not be sent */
export async function incompleteChapters(client: Pick<PrismaClient, "chapter">): Promise<string[]> {
  const chapters = await client.chapter.findMany({ where: { status: { not: "DRAFT" } }, select: COLUMNS });
  return chapters.flatMap((chapter) => {
    const missing = missingSettings(chapter);
    return missing.length > 0 ? [`The settings of ${chapter.fullName} lack: ${missing.join(", ")}`] : [];
  });
}

export async function prepareSettings(client: Pick<PrismaClient, "chapter" | "chapterDomain" | "$transaction">, env: Record<string, string | undefined>): Promise<Prepared> {
  const filled = await fillFirstChapter(client);
  const address = await importFirstHostname(client, env);
  return {
    problems: [...(await incompleteChapters(client)), ...address.problems],
    notes: [...(filled ? ["The first chapter was filled in from src/lib/first-chapter.ts. From now on, the database counts."] : []), ...address.notes],
  };
}
