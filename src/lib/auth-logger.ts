/**
 * Error logger for Auth.js. A rejected login (wrong password, unknown or
 * locked account) is normal operation, but Auth.js reports it as an error
 * with a stack trace. It is left out here: src/lib/credentials.ts writes
 * LOGIN_FAILED and LOGIN_LOCKED to the audit log instead.
 *
 * Everything else is logged like Auth.js does itself, with the same prefix:
 * docs/deployment/coolify-deployment.md refers to "[auth][error] MissingCSRF".
 */
export function logAuthError(error: Error) {
  // Auth.js errors carry their name in `type`, `name` can be minified
  const type = "type" in error && typeof error.type === "string" ? error.type : error.name;
  if (type === "CredentialsSignin") return;

  console.error(`[auth][error] ${type}: ${error.message}`);
  // The original error, e.g. from the database, is wrapped in the cause
  const cause = error.cause;
  const original = cause && typeof cause === "object" && "err" in cause ? cause.err : undefined;
  const stack = original instanceof Error ? original.stack : error.stack;
  if (stack) console.error(stack);
}
