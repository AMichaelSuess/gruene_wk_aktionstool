import { checkConfig } from "@/lib/config-check";
import { prisma } from "@/lib/db";
import { prepareSettings } from "@/lib/startup";

/** Node.js-only part of src/instrumentation.ts (uses process.exit) */
export async function start() {
  const problems = checkConfig();
  if (process.env.DATABASE_URL) {
    try {
      const prepared = await prepareSettings(prisma, process.env);
      problems.push(...prepared.problems);
      for (const note of prepared.notes) console.info(`Configuration: ${note}`);
    } catch (error) {
      console.error(error);
      problems.push("The settings of the chapter could not be read from the database");
    }
  }
  // Only for the import above. Auth.js would replace the host of every request with it
  delete process.env.NEXTAUTH_URL;
  delete process.env.AUTH_URL;
  if (problems.length === 0) return;

  const message = `Configuration incomplete:\n- ${problems.join("\n- ")}`;
  if (process.env.NODE_ENV === "production") {
    // Fail fast: better no start than mails with wrong links or open
    // endpoints. Exiting makes the container visibly fail in Coolify.
    console.error(message);
    process.exit(1);
  }
  console.warn(message);
}
