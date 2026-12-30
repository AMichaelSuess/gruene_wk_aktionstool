/**
 * Security tests: what Auth.js errors leave in the log
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { logAuthError } from "@/lib/auth-logger";

// Shaped like the errors of Auth.js, which Vitest cannot import (next-auth
// needs the module resolution of Next.js)
function authError(type: string, message = "", cause?: { err: Error }) {
  return Object.assign(new Error(message), { type, cause });
}

const log = vi.spyOn(console, "error").mockImplementation(() => {});
const info = vi.spyOn(console, "info").mockImplementation(() => {});
const output = () => log.mock.calls.flat().join("\n");

afterEach(() => {
  log.mockClear();
  info.mockClear();
});

describe("logAuthError", () => {
  it("a rejected login is not logged as an error", () => {
    logAuthError(authError("CredentialsSignin"));
    expect(log).not.toHaveBeenCalled();
  });

  it("made-up addresses of scanners are not worth a line", () => {
    logAuthError(authError("UnknownAction", "Cannot parse action at /api/auth/.env"));
    expect(log).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it("a cookie from before a new secret is a warning, a missing CSRF token too", () => {
    logAuthError(authError("JWTSessionError", "", { err: new Error("no matching decryption secret") }));
    logAuthError(authError("MissingCSRF", "CSRF token was missing"));
    expect(log).not.toHaveBeenCalled();
    expect(info.mock.calls.map(([line]) => JSON.parse(String(line)) as unknown)).toEqual([
      expect.objectContaining({ level: "warn", event: "AUTH_ERROR", type: "JWTSessionError" }),
      expect.objectContaining({ level: "warn", event: "AUTH_ERROR", type: "MissingCSRF" }),
    ]);
  });

  it("an error during the login shows the original cause, without what it quotes", () => {
    logAuthError(authError("CallbackRouteError", "failed", { err: new Error("database is down\nfor kim@example.org") }));
    expect(JSON.parse(output())).toMatchObject({ level: "error", type: "CallbackRouteError", message: "database is down" });
    expect(output()).not.toContain("kim@example.org");
  });
});
