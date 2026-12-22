/**
 * Fixed environment for the golden master tests.
 *
 * src/lib reads organisation, theme, labels and base URL from environment
 * variables when a module is imported. The Docker build runs the tests with
 * the production values set, so every variable that src/lib reads is blanked:
 * modules imported with `importPinned()` use their built-in defaults everywhere.
 */
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { vi } from "vitest";

const LIB = path.resolve(__dirname, "../../lib");

function envNamesReadBy(dir: string): string[] {
  const names = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    for (const match of readFileSync(path.join(dir, file), "utf8").matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
      names.add(match[1]);
    }
  }
  names.delete("NODE_ENV");
  return [...names];
}

/**
 * Blanks the configuration, fixes base URL, time zone and clock, then imports
 * the module under test fresh, so it reads the fixed values.
 */
export async function importPinned<T>(load: () => Promise<T>): Promise<T> {
  for (const name of envNamesReadBy(LIB)) vi.stubEnv(name, "");
  vi.stubEnv("NEXTAUTH_URL", "https://aktionen.example.org");
  vi.stubEnv("TZ", "Europe/Berlin");
  vi.resetModules();
  const loaded = await load();
  // Frozen only after the import, so the clock can't interfere with module loading
  vi.useFakeTimers({ now: new Date("2027-03-01T08:00:00Z"), toFake: ["Date"] });
  return loaded;
}

/** Like the test timeout in vitest.config.ts: the first import of a module can be slow under load */
export const IMPORT_TIMEOUT = 30_000;

export function unpinEnv() {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetModules();
}
