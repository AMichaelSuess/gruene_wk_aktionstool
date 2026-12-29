/**
 * The database as one chapter sees it: every query is limited to its rows,
 * every new row gets its ID. The first of three safeguards; the others are the
 * foreign keys that include `chapterId` and the isolation test
 * (src/__tests__/isolation/).
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import { getChapterSettings } from "@/lib/chapter-settings";
import { prisma } from "@/lib/db";

/**
 * Models with a `chapterId`, except for the addresses of the chapters and the links from
 * emails, which only the login reads. A new one in schema.prisma is missing here until it
 * is added: a test compares both
 */
export const CHAPTER_MODELS = [
  "Membership",
  "Team",
  "UserTeam",
  "District",
  "Action",
  "ActionTeam",
  "Signup",
  "EmailLog",
  "ActionStatistic",
  "ActionStatisticTeam",
] as const satisfies Prisma.ModelName[];

type Models = Pick<PrismaClient, Uncapitalize<(typeof CHAPTER_MODELS)[number]>>;

/** Inside of a transaction */
export type ChapterTx = Models & { readonly chapterId: string };

export type ChapterDb = ChapterTx & {
  $transaction<T extends Prisma.PrismaPromise<unknown>[]>(queries: [...T]): Promise<{ [K in keyof T]: Awaited<T[K]> }>;
  $transaction<T>(work: (tx: ChapterTx) => Promise<T>): Promise<T>;
};

type Args = Record<string, unknown>;
const isObject = (value: unknown): value is Args => typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof Date);

/** Adds the chapter to a filter or to new data; another one is a mistake in the code */
function inChapter(value: unknown, chapterId: string): Args {
  const object = (value ?? {}) as Args;
  if (object.chapterId !== undefined && object.chapterId !== chapterId) throw new Error("Query for another chapter");
  return { ...object, chapterId };
}

/** `connect` would take the chapter of the row it connects to, and `chapterId` never changes */
function assertStaysInChapter(data: unknown): void {
  if (Array.isArray(data)) return data.forEach(assertStaysInChapter);
  if (!isObject(data)) return;
  for (const [key, value] of Object.entries(data)) {
    if (key === "connect" || key === "connectOrCreate" || key === "chapter") {
      throw new Error(`"${key}" could lead to another chapter, write the ID instead`);
    }
    assertStaysInChapter(value);
  }
}

/** An account can belong to several chapters: from there, relations lead out of this one */
function assertNoWayThroughAccounts(args: unknown, inAccount = false): void {
  if (Array.isArray(args)) return args.forEach((item) => assertNoWayThroughAccounts(item, inAccount));
  if (!isObject(args)) return;
  for (const [key, value] of Object.entries(args)) {
    if (inAccount && (key === "memberships" || key === "actions")) throw new Error(`"${key}" of an account can belong to another chapter`);
    assertNoWayThroughAccounts(value, inAccount || key === "user" || key === "createdBy");
  }
}

const WITH_WHERE = new Set<string>([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany",
  "count", "aggregate", "groupBy",
  "update", "updateMany", "updateManyAndReturn", "delete", "deleteMany",
]);
const WITH_NEW_DATA = new Set<string>(["create", "createMany", "createManyAndReturn"]);

/** The arguments of a query, limited to the chapter. Refuses what it doesn't know */
export function scopeArgs(model: string, operation: string, args: unknown, chapterId: string): Args {
  if (!(CHAPTER_MODELS as readonly string[]).includes(model)) throw new Error(`${model} does not belong to a chapter`);
  const given = (args ?? {}) as Args;
  assertNoWayThroughAccounts(given);
  for (const key of ["data", "create", "update"]) assertStaysInChapter(given[key]);

  if (WITH_WHERE.has(operation)) {
    const { data } = given;
    if (isObject(data) && data.chapterId !== undefined) inChapter(data, chapterId);
    return { ...given, where: inChapter(given.where, chapterId) };
  }
  if (WITH_NEW_DATA.has(operation)) {
    const { data } = given;
    return { ...given, data: Array.isArray(data) ? data.map((row) => inChapter(row, chapterId)) : inChapter(data, chapterId) };
  }
  if (operation === "upsert") {
    if (isObject(given.update) && given.update.chapterId !== undefined) inChapter(given.update, chapterId);
    return { ...given, where: inChapter(given.where, chapterId), create: inChapter(given.create, chapterId) };
  }
  throw new Error(`"${operation}" is not limited to a chapter yet`);
}

/** The database of one chapter. It has no accounts, no settings and no raw SQL: those are not limited to a chapter */
export function chapterDb(chapterId: string, client: PrismaClient = prisma): ChapterDb {
  const scoped = client.$extends({
    client: { chapterId },
    query: {
      $allModels: {
        $allOperations: ({ model, operation, args, query }) => query(scopeArgs(model, operation, args, chapterId) as typeof args),
      },
    },
  });
  return scoped as unknown as ChapterDb;
}

/** The chapter whose address the request came to */
export async function currentChapterId(): Promise<string> {
  return (await getChapterSettings()).id;
}

/** The database of the chapter whose address the request came to */
export async function currentDb(): Promise<ChapterDb> {
  return chapterDb(await currentChapterId());
}

/** Until the end of the transaction, any other one that asks for the same key waits */
export async function lockUntilCommit(tx: ChapterTx, key: string): Promise<void> {
  await (tx as unknown as PrismaClient).$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}
