/**
 * All IDs in the database are UUIDs. Until December 2026 they were cuids: the
 * migration 20261229100000_uuids calculated the UUID of every row from its old
 * ID, so links that were sent, shared or printed before can still be resolved.
 */
import { createHash } from "node:crypto";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const LEGACY_ID = /^c[a-z0-9]{24}$/;

export const isUuid = (value: string) => UUID.test(value);

/** The UUID of a row that had this ID before; the same formula as in the migration */
export function legacyUuid(id: string): string {
  const hash = createHash("md5").update(id).digest("hex");
  const hex = `${hash.slice(0, 12)}8${hash.slice(13, 16)}a${hash.slice(17)}`;
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

/** An ID from a link, translated if it is an old one */
export const currentId = (id: string) => (LEGACY_ID.test(id) ? legacyUuid(id) : id);

/**
 * The same address with new IDs, for the pages and public routes of an action
 * and for "?actions="; null if it has no old ID.
 */
export function withCurrentIds(url: { pathname: string; search: string }): string | null {
  const pathname = url.pathname.replace(/(\/actions\/)(c[a-z0-9]{24})(?=\/|$)/, (_match, before: string, id: string) => before + legacyUuid(id));
  const params = new URLSearchParams(url.search);
  const actions = params.get("actions") ?? "";
  const translated = actions.split(",").map(currentId).join(",");
  if (translated === actions) return pathname === url.pathname ? null : pathname + url.search;
  params.set("actions", translated);
  return `${pathname}?${params}`;
}

/** No row has it */
const NO_ID = "00000000-0000-0000-0000-000000000000";

const isIdField = (key: string) => (key === "id" || key.endsWith("Id")) && key !== "legacyId";
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null);

/** The value of an ID field in a filter: a string, or operators like { in: [...] } */
function validIds(value: unknown): unknown {
  if (typeof value === "string") return isUuid(value) ? value : NO_ID;
  if (Array.isArray(value)) return value.map(validIds);
  if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, validIds(inner)]));
  return value;
}

/**
 * Query arguments in which an ID that is no UUID matches nothing. The
 * database would answer with an error instead, but for a visitor both are the
 * same: there is no such thing. Data to write stays as it is.
 */
export function withValidIds<T>(args: T): T {
  if (Array.isArray(args)) return args.map(withValidIds) as T;
  if (!isPlainObject(args)) return args;
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => {
      if (key === "data" || key === "create" || key === "update") return [key, value];
      return [key, isIdField(key) ? validIds(value) : withValidIds(value)];
    })
  ) as T;
}
