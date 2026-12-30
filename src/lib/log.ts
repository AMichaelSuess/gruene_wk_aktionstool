/**
 * The log of the server: one line per event on stdout or stderr, where the container
 * platform keeps it. JSON in production, readable in development. What is logged at which
 * level, and why: docs/implementation/logging.md.
 *
 * Pass IDs, counts and names of fields only, never personal data or secrets. Three things
 * help with that: `Details` refuses the usual suspects at compile time, redact() removes what
 * looks like an address, link or token, and describeError() leaves out what an error quotes.
 * They are a safety net, not a permission: no pattern recognizes a name.
 */

const LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LEVELS)[number];

type LogValue = string | number | boolean | null | undefined | string[];
type Private = "email" | "name" | "firstName" | "lastName" | "phone" | "signalName" | "address" | "password" | "token" | "link" | "url" | "body";
export type Details = Record<string, LogValue> & { [key in Private]?: never };

const isLevel = (value: string | undefined): value is LogLevel => LEVELS.some((level) => level === value);

/** LOG_LEVEL, or a sensible one: an unknown value must not silence the log */
export function logLevel(env: Record<string, string | undefined> = process.env): LogLevel {
  const wanted = env.LOG_LEVEL?.trim().toLowerCase();
  if (isLevel(wanted)) return wanted;
  return env.NODE_ENV === "development" ? "debug" : "info";
}

// The console as it was before forwardConsole(). The proxy and the pages are separate
// bundles in the same process: only the global object is shared between them
const shared = globalThis as unknown as { consoleBeforeLog?: Pick<Console, "info" | "error"> };
const output = () => shared.consoleBeforeLog ?? console;

const MAX_TEXT = 300;

/** Removes what looks like personal data or a secret from a text that we didn't write */
export function redact(text: string): string {
  return text
    .replace(/:\/\/[^\s/@]*@/g, "://[credentials]@")
    .replace(/[^\s@"'<>()=,;:]+@[^\s@"'<>()=,;:]+\.[^\s@"'<>()=,;:.]+/g, "[email]")
    // Links carry tokens and addresses behind ? and #
    .replace(/(https?:\/\/[^\s?#"']*|\/[^\s?#"']*)[?#][^\s"']+/g, "$1?[…]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [token]")
    .replace(/\beyJ[\w-]+(\.[\w-]*)+/g, "[token]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[token]")
    .replace(/(?<![\w.:-])(\+|00?)[1-9][\d /()-]{5,}\d(?![\w.:-])/g, "[phone]")
    // PostgreSQL quotes values: "Key (first_name)=(Kim)", "invalid input syntax for type uuid: "Kim""
    .replace(/\)=\([^)]*\)/g, ")=([…])")
    .replace(/: ".*"/g, ': "[…]"')
    .slice(0, MAX_TEXT);
}

const clean = (value: LogValue) =>
  typeof value === "string" ? redact(value) : Array.isArray(value) ? value.map(redact) : value;

// The same problem on every request would bury everything else, e.g. while the database is down
const WINDOW_MS = 60_000;
const MAX_PROBLEMS = 1_000;
const problems = new Map<string, { until: number; count: number }>();

/** Whether to write another line about this problem, and how many were left out before it */
function admit(key: string, perMinute: number): { suppressed?: number } | null {
  const now = Date.now();
  const known = problems.get(key);
  if (known && now < known.until) return ++known.count > perMinute ? null : {};
  if (!known && problems.size >= MAX_PROBLEMS) problems.clear();
  problems.set(key, { until: now + WINDOW_MS, count: 1 });
  const suppressed = known ? known.count - perMinute : 0;
  return suppressed > 0 ? { suppressed } : {};
}

function readable(level: LogLevel, event: string, details: Record<string, unknown>): string {
  const pairs = Object.entries(details).filter(([, value]) => value !== undefined);
  const text = pairs.map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`);
  return [new Date().toISOString().slice(11, 19), level.toUpperCase().padEnd(5), event, ...text].join(" ");
}

/** Whatever the level: for the audit log, which must be complete */
export function writeLine(level: LogLevel, event: string, details: Record<string, unknown>) {
  const line =
    process.env.NODE_ENV === "development"
      ? readable(level, event, details)
      : JSON.stringify({ at: new Date().toISOString(), level, event, ...details });
  if (level === "error") output().error(line);
  else output().info(line);
}

interface Options {
  /** At most this many lines a minute with the same event and `about` */
  perMinute?: number;
  about?: string;
}

function write(level: LogLevel, event: string, details: Record<string, unknown>, { perMinute, about = "" }: Options) {
  if (LEVELS.indexOf(level) < LEVELS.indexOf(logLevel())) return;
  const admitted = perMinute ? admit(`${event}|${about}`, perMinute) : {};
  if (admitted) writeLine(level, event, { ...details, ...admitted });
}

export const cleaned = (details: Details) => Object.fromEntries(Object.entries(details).map(([key, value]) => [key, clean(value)]));

const at = (level: LogLevel) => (event: string, details: Details = {}, options: Options = {}) => write(level, event, cleaned(details), options);

export const log = {
  /** Only while looking for a problem */
  debug: at("debug"),
  /** Something happened that should happen */
  info: at("info"),
  /** Works, but somebody should look at it if it goes on */
  warn: at("warn"),
  /** Something is broken: somebody has to do something */
  error: at("error"),
};

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : undefined);
const read = (value: unknown, key: string): unknown => (value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined);

/**
 * What the log says about an error. Never its full message: Prisma's quotes the arguments of
 * the failed call, the JSON parser the text it was given. Only the frames of the stack,
 * because the stack begins with the message.
 */
export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { name: typeof error };
  const lines = error.message.split("\n").map((line) => line.trim()).filter(Boolean);
  const isPrisma = error.name.startsWith("PrismaClient");
  // Prisma says what went wrong in the last line. The arguments in between start with a bracket or a sign
  const reason = isPrisma && lines.length > 1 && /^[A-Z]/.test(lines[lines.length - 1]) ? ` ${lines[lines.length - 1]}` : "";
  const isParser = error instanceof SyntaxError && error.message.includes("JSON");
  const message = isParser ? "Invalid JSON" : redact(`${lines.at(0) ?? ""}${reason}`);
  // Only what ends like a place in a file. Not redacted: "node_modules/@prisma/…" looks like an address
  const frames = (error.stack ?? "").split("\n").filter((line) => /^\s+at [^@]*\S*:\d+:\d+\)?$/.test(line)).slice(0, 6).map((line) => line.trim());
  const { cause } = error;
  return {
    name: error.name,
    code: text(read(error, "code")),
    // Of the mail server
    responseCode: text(read(error, "responseCode")),
    message: message || undefined,
    cause: cause instanceof Error ? [cause.name, text(read(cause, "code"))].filter(Boolean).join(" ") : undefined,
    stack: frames.length > 0 ? frames : undefined,
  };
}

/** An error with what is known about it. The same one is written at most 5 times a minute */
export function logError(level: "warn" | "error", event: string, error: unknown, details: Details = {}) {
  const described = describeError(error);
  const about = [details.route, details.type, described.name, described.code].join("|");
  write(level, event, { ...cleaned(details), ...described }, { perMinute: 5, about });
}

/** For links that are only sent by email: without a mail server, developers find them in the console. Never in production, whatever is configured */
export function showInDevelopment(message: string) {
  if (process.env.NODE_ENV === "development") output().info(message);
}

/**
 * Next.js and the libraries write to the console by themselves, errors with everything they
 * quote. After this, their lines look like ours and go through the same checks. Production
 * only: in development, their output is made for people.
 */
export function forwardConsole() {
  if (shared.consoleBeforeLog) return;
  shared.consoleBeforeLog = { info: console.info.bind(console), error: console.error.bind(console) };
  const forward = (level: LogLevel) => (...parts: unknown[]) => {
    const error = parts.find((part) => part instanceof Error);
    const message = redact(parts.filter((part) => typeof part === "string").join(" ").trim());
    const about = error ? [error.name, error.message].join("|") : message;
    write(level, "CONSOLE", { ...(error ? describeError(error) : {}), ...(message ? { text: message } : {}) }, { perMinute: 5, about });
  };
  console.error = forward("error");
  console.warn = forward("warn");
  console.info = console.log = forward("info");
  console.debug = forward("debug");
}
