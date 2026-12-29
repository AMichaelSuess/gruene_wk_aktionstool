/**
 * What the server does with the settings of the chapter before it answers
 * requests (src/instrumentation-node.ts): import them on the first start, and
 * check that nothing is missing.
 */
import type { PrismaClient } from "@prisma/client";
import { settingsProblems } from "@/lib/chapter-defaults";
import { isComplete } from "@/lib/chapter-schema";
import { defaultedVariables, differingVariables, FIRST_CHAPTER_ID, importChapterSettings, type Env } from "@/lib/chapter-import";

interface Prepared {
  /** Any of these must stop a production server */
  problems: string[];
  /** For the log. Names variables, never their values */
  notes: string[];
}

export async function prepareSettings(client: Pick<PrismaClient, "chapter">, env: Env): Promise<Prepared> {
  const imported = await importChapterSettings(client, env);
  if (imported.result === "failed") return { problems: imported.problems, notes: [] };

  const settings = await client.chapter.findUniqueOrThrow({ where: { id: FIRST_CHAPTER_ID } });
  if (!isComplete(settings)) return { problems: ["The first chapter has no settings"], notes: [] };
  const problems = settingsProblems(settings, env);
  const notes: string[] = [];
  if (imported.result === "imported") {
    notes.push("The settings of the chapter were imported from the environment. From now on, the database counts.");
  } else {
    const differing = differingVariables(env, settings);
    if (differing.length > 0) {
      notes.push(`These variables differ from the settings in the database and have no effect: ${differing.join(", ")}`);
    }
  }
  const defaulted = defaultedVariables(env, settings);
  if (defaulted.length > 0) {
    notes.push(`The chapter left these settings empty, the variables are used as defaults: ${defaulted.join(", ")}`);
  }
  return { problems, notes };
}
