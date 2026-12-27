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
const output = () => log.mock.calls.flat().join("\n");

afterEach(() => log.mockClear());

describe("logAuthError", () => {
  it("a rejected login is not logged as an error", () => {
    logAuthError(authError("CredentialsSignin"));
    expect(log).not.toHaveBeenCalled();
  });

  it("other errors keep the prefix the deployment docs refer to", () => {
    logAuthError(authError("MissingCSRF", "CSRF token was missing"));
    expect(output()).toContain("[auth][error] MissingCSRF");
  });

  it("an error during the login shows the original cause", () => {
    logAuthError(authError("CallbackRouteError", "failed", { err: new Error("database is down") }));
    expect(output()).toContain("[auth][error] CallbackRouteError");
    expect(output()).toContain("database is down");
  });
});
