import { logServerError } from "@/lib/audit";
import { checkConfig } from "@/lib/config-check";
import { prisma } from "@/lib/db";
import { inviteFirstAdmin } from "@/lib/first-admin";
import { forwardConsole, log, logLevel } from "@/lib/log";
import { prepareSettings } from "@/lib/startup";

/** Node.js-only part of src/instrumentation.ts (uses process.exit) */
export async function start() {
  if (process.env.NODE_ENV === "production") forwardConsole();
  const problems = checkConfig();
  if (process.env.DATABASE_URL) {
    try {
      const prepared = await prepareSettings(prisma, process.env);
      problems.push(...prepared.problems);
      for (const note of prepared.notes) log.info("CONFIGURATION", { note });
    } catch (error) {
      logServerError("start", error);
      problems.push("The settings of the chapters could not be read from the database");
    }
  }
  // Only for the first start, above. Auth.js would replace the host of every request with it
  delete process.env.NEXTAUTH_URL;
  delete process.env.AUTH_URL;
  if (problems.length === 0) {
    log.info("SERVER_STARTED", { logLevel: logLevel() });
    // Not awaited: a slow mail server must not delay the first answer
    inviteFirstAdmin(process.env).catch((error: unknown) => logServerError("inviteFirstAdmin", error));
    return;
  }

  if (process.env.NODE_ENV === "production") {
    // Fail fast: better no start than mails with wrong links or open
    // endpoints. Exiting makes the container visibly fail in Coolify.
    log.error("CONFIGURATION_INCOMPLETE", { problems });
    process.exit(1);
  }
  log.warn("CONFIGURATION_INCOMPLETE", { problems });
}
