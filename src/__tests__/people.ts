/**
 * In-memory stand-ins for the tables of accounts and memberships. They apply filters and
 * changes like the database would, so a test can look at what is stored afterwards.
 *
 *   const people = fakePeople();
 *   const mockPrisma = people.withModels({ loginToken: … }) satisfies MockClient;
 *   beforeEach(() => people.reset([{ id: "u1", email: "…", role: "EXPERT" }]));
 */
import { Prisma, type Role } from "@prisma/client";
import { vi } from "vitest";
import { FIRST_CHAPTER_ID } from "@/lib/first-chapter";
import { mockModel, type MockRow } from "./prisma-mock";

type Row = MockRow<"user">;
type Values = Record<string, unknown>;

interface InChapter {
  role: Role;
  active?: boolean;
  teamIds?: string[];
  chapterId?: string;
}

/** One membership, as queries with WITH_MEMBERSHIPS return it */
export const membership = ({ role, active = true, teamIds = [], chapterId = FIRST_CHAPTER_ID }: InChapter) => ({
  chapterId,
  role,
  active,
  invitedFirstName: null as string | null,
  invitedLastName: null as string | null,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  teams: teamIds.map((teamId) => ({ teamId, team: { id: teamId, name: `Team ${teamId}` } })),
});

/** An account together with what it is in the chapter of the tests, for fixtures: `const EXPERT = { … } satisfies Person` */
export type Person = Row & Partial<Omit<InChapter, "chapterId">>;

/** The account as the database returns it, with its memberships: the one described here, and further ones if there are any */
export function person({ role, active, teamIds, ...fields }: Person): Row {
  // The default of the database
  const account = { platformAdmin: false, ...fields };
  return role ? { ...account, memberships: [membership({ role, active, teamIds }), ...(account.memberships ?? [])] } : account;
}

const isObject = (value: unknown): value is Values => typeof value === "object" && value !== null && !(value instanceof Date) && !Array.isArray(value);
const plain = (value: unknown) => (value instanceof Date ? value.getTime() : (value ?? null));

const OPERATORS: Record<string, (actual: never, expected: never) => boolean> = {
  in: (actual, expected: unknown[]) => expected.includes(actual),
  not: (actual, expected) => plain(actual) !== plain(expected),
  gt: (actual, expected) => actual !== null && actual > expected,
  lt: (actual, expected) => actual !== null && actual < expected,
  lte: (actual, expected) => actual !== null && actual <= expected,
  endsWith: (actual: string, expected: string) => actual.endsWith(expected),
  some: (actual: Values[] | undefined, expected: Values) => (actual ?? []).some((row) => matches(row, expected)),
  every: (actual: Values[] | undefined, expected: Values) => (actual ?? []).every((row) => matches(row, expected)),
};

/** Whether a row meets a Prisma filter. Fails for a condition it doesn't know, instead of ignoring it */
export function matches(row: Values, where: unknown): boolean {
  return Object.entries((where ?? {}) as Values).every(([key, expected]) => {
    if (expected === undefined) return true;
    if (key === "OR") return (expected as Values[]).some((condition) => matches(row, condition));
    if (key === "NOT") return !matches(row, expected);
    if (key === "chapterId_userId") return matches(row, expected);
    const actual = row[key];
    if (!isObject(expected)) return plain(actual) === plain(expected);
    if (isObject(actual)) return matches(actual, expected);
    return Object.entries(expected).every(([operator, value]) => {
      const check = OPERATORS[operator];
      if (!check) throw new Error(`Unknown condition ${key}.${operator}`);
      return check((actual ?? null) as never, value as never);
    });
  });
}

function apply(row: Values, data: Values): void {
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    row[key] = isObject(value) && typeof value.increment === "number" ? Number(row[key] ?? 0) + value.increment : value;
  }
}

const duplicate = () => new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" });

type NewMembership = Omit<InChapter, "teamIds"> & { userId?: string; invitedFirstName?: string; invitedLastName?: string | null; teams?: { create: { teamId: string }[] } };

export function fakePeople() {
  const models = {
    user: mockModel("user", "findUnique", "findFirst", "findMany", "count", "create", "update", "updateMany", "deleteMany"),
    membership: mockModel("membership", "findUnique", "findMany", "count", "create", "createMany", "updateMany", "delete", "deleteMany"),
    userTeam: mockModel("userTeam", "deleteMany", "createMany"),
    // How many actions the people of the admin list have created
    action: mockModel("action", "groupBy"),
    $transaction: vi.fn(),
  };
  let rows: Row[] = [];

  type Stored = ReturnType<typeof membership>;
  const membershipsOf = (user: Row) => (user.memberships ??= []) as unknown as Stored[];
  /** Every membership with what a query could include */
  const all = () => rows.flatMap((user) => membershipsOf(user).map((stored) => ({ user, stored, row: { ...stored, userId: user.id, user } as Values })));
  const found = (where: unknown) => all().filter(({ row }) => matches(row, where));

  function addMembership(user: Row, { teams, invitedFirstName, invitedLastName, ...rest }: NewMembership) {
    const added = { ...membership({ ...rest, teamIds: teams?.create.map(({ teamId }) => teamId) }), createdAt: new Date() };
    if (membershipsOf(user).some(({ chapterId }) => chapterId === added.chapterId)) return false;
    // The mocked database knows no limit to a chapter: queries that take "the" membership find the newest one
    membershipsOf(user).unshift({ ...added, invitedFirstName: invitedFirstName ?? null, invitedLastName: invitedLastName ?? null });
    return true;
  }
  const userOf = (id: string | undefined) => {
    const user = rows.find((row) => row.id === id);
    if (!user) throw new Error("Foreign key: no such account");
    return user;
  };
  // What a query returned doesn't change afterwards
  const copy = <T>(value: T): T => structuredClone(value);

  /** From now on, these accounts are stored and no others */
  function set(people: Person[]) {
    rows = copy(people.map(person));
  }

  /** Call in beforeEach, after clearing the mocks */
  function reset(people: Person[]) {
    set(people);
    const { user, membership: memberships, userTeam } = models;
    models.action.groupBy.mockImplementation((async () => []) as never);
    models.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(client));

    user.findUnique.mockImplementation(async ({ where }) => copy(rows.find((row) => matches(row, where)) ?? null));
    user.findFirst.mockImplementation(async (args) => copy(rows.find((row) => matches(row, args?.where)) ?? null));
    user.findMany.mockImplementation(async (args) => copy(rows.filter((row) => matches(row, args?.where))));
    user.count.mockImplementation(async (args) => rows.filter((row) => matches(row, args?.where)).length);
    user.create.mockImplementation(async ({ data }) => {
      const { memberships: nested, ...account } = data as Row & { memberships?: { create: NewMembership } };
      if (rows.some(({ email }) => email === data.email)) throw duplicate();
      const row: Row = { id: "new-user", sessionVersion: 0, mustChangePassword: false, platformAdmin: false, password: null, consentAt: null, ...account, memberships: [] };
      rows.push(row);
      if (nested) addMembership(row, nested.create);
      return copy(row);
    });
    user.update.mockImplementation(async ({ where, data }) => {
      const row = rows.find((candidate) => matches(candidate, where));
      if (!row) throw new Error("Record to update not found");
      apply(row, data as Values);
      return copy(row);
    });
    user.updateMany.mockImplementation(async ({ where, data }) => {
      const changed = rows.filter((row) => matches(row, where));
      for (const row of changed) apply(row, data as Values);
      return { count: changed.length };
    });
    user.deleteMany.mockImplementation(async (args) => {
      const kept = rows.filter((row) => !matches(row, args?.where));
      const count = rows.length - kept.length;
      rows = kept;
      return { count };
    });

    memberships.findUnique.mockImplementation(async ({ where }) => copy((found(where).at(0)?.row ?? null) as MockRow<"membership"> | null));
    memberships.findMany.mockImplementation(async (args) => copy(found(args?.where).map(({ row }) => row as MockRow<"membership">)));
    memberships.count.mockImplementation(async (args) => found(args?.where).length);
    memberships.create.mockImplementation(async ({ data }) => {
      const added = data as unknown as NewMembership;
      if (!addMembership(userOf(added.userId), added)) throw duplicate();
      return {};
    });
    memberships.createMany.mockImplementation(async (args) => {
      const added = args?.data as NewMembership;
      return { count: addMembership(userOf(added.userId), added) ? 1 : 0 };
    });
    memberships.updateMany.mockImplementation(async ({ where, data }) => {
      const changed = found(where);
      for (const { stored } of changed) apply(stored, data as Values);
      return { count: changed.length };
    });
    const remove = async (args?: { where?: unknown }) => {
      const removed = found(args?.where);
      for (const { user: owner, stored } of removed) membershipsOf(owner).splice(membershipsOf(owner).indexOf(stored), 1);
      return { count: removed.length };
    };
    memberships.deleteMany.mockImplementation(remove);
    memberships.delete.mockImplementation(async (args) => ((await remove(args)), {}));

    userTeam.deleteMany.mockImplementation(async (args) => {
      for (const { stored } of found(args?.where)) stored.teams = [];
      return { count: 0 };
    });
    userTeam.createMany.mockImplementation(async (args) => {
      const added = [args?.data ?? []].flat() as { chapterId: string; userId: string; teamId: string }[];
      for (const { teamId, ...key } of added) found(key).at(0)!.stored.teams.push({ teamId, team: { id: teamId, name: `Team ${teamId}` } });
      return { count: added.length };
    });
  }

  // Transactions see the other models of the test, too: it passes its whole client
  let client: object = models;
  return {
    models,
    reset,
    /** With further models: `const mockPrisma = people.withModels({ loginToken: … })` */
    withModels<T extends object>(more: T): typeof models & T {
      const complete = { ...models, ...more };
      if ("action" in more) complete.action = { ...models.action, ...(more.action as typeof models.action) };
      client = complete;
      return complete;
    },
    set,
    /** What is stored now, by ID or address */
    get: (key: string) => {
      const user = rows.find((row) => row.id === key || row.email === key);
      if (!user) return null;
      const here = membershipsOf(user).find(({ chapterId }) => chapterId === FIRST_CHAPTER_ID);
      return { ...user, role: here?.role, active: here?.active, teamIds: here?.teams.map(({ teamId }) => teamId) };
    },
    /** One more account, next to those that are stored */
    add: (added: Person) => void rows.push(copy(person(added))),
    /** Something else changes the account, or what it is in the chapter of the tests */
    change(key: string, { role, active, ...data }: Person) {
      const user = rows.find((row) => row.id === key || row.email === key)!;
      apply(user, data);
      apply(membershipsOf(user).find(({ chapterId }) => chapterId === FIRST_CHAPTER_ID)!, { role, active });
    },
    all: () => rows,
  };
}
