/**
 * Typed Prisma mocks for route handler tests.
 *
 * `mockModel("action", "findUnique", "update")` returns a `vi.fn()` per
 * operation, typed from Prisma's generated client: the arguments are the
 * operation's real argument type, so `mock.calls[0][0].data.title` is
 * checked, and a mocked result may leave out any field (tests return only
 * what the code under test reads) and may contain relations and `_count` at
 * any depth (whatever the route includes), but may not contain a field the
 * model does not have. A renamed field in schema.prisma is then a compile error
 * in every test that still uses the old name, instead of a test that keeps
 * passing because the code now reads `undefined`.
 */
import type { Prisma } from "@prisma/client";
import { vi, type Mock } from "vitest";

type ModelProp = Prisma.TypeMap["meta"]["modelProps"];
type Operations<P extends ModelProp> = Prisma.TypeMap["model"][Capitalize<P>]["operations"];
type OperationName<P extends ModelProp> = keyof Operations<P> & string;
type Args<P extends ModelProp, O extends OperationName<P>> = Operations<P>[O] extends { args: infer A } ? A : never;
type PrismaResult<P extends ModelProp, O extends OperationName<P>> = Operations<P>[O] extends { result: infer R }
  ? R
  : never;

/** Every field optional, at every depth; unknown fields stay errors. */
export type DeepPartial<T> = T extends Date
  ? T
  : T extends readonly (infer U)[]
    ? DeepPartial<U>[]
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

/**
 * A record with every relation and `_count` included, at every depth.
 * Prisma's own result type has the scalars only, because it does not know
 * the `include` of the call.
 */
type Row<Payload> = Payload extends { scalars: infer Scalars; objects: infer Objects }
  ? Scalars & { [K in keyof Objects]: Related<Objects[K]> } & { _count: { [K in keyof Objects]: number } }
  : never;
type Related<T> = T extends readonly (infer U)[] ? Row<U>[] : T extends null ? null : Row<T>;

type ModelRow<P extends ModelProp> = Row<Prisma.TypeMap["model"][Capitalize<P>]["payload"]>;

/**
 * A fixture record of a model, for `const ACTION = { … } satisfies MockRow<"action">`:
 * `satisfies` keeps the literal types (`status: "ACTIVE"`), so the fixture
 * still fits the mocks after a spread.
 */
export type MockRow<P extends ModelProp> = DeepPartial<ModelRow<P>>;

type Result<P extends ModelProp, O extends OperationName<P>> = O extends
  | "findMany"
  | "createManyAndReturn"
  | "updateManyAndReturn"
  ? ModelRow<P>[]
  : O extends "findUnique" | "findFirst"
    ? ModelRow<P> | null
    : O extends "findUniqueOrThrow" | "findFirstOrThrow" | "create" | "update" | "upsert" | "delete"
      ? ModelRow<P>
      : PrismaResult<P, O>;

export type MockedOperation<P extends ModelProp, O extends OperationName<P>> = Mock<
  (args: Args<P, O>) => Promise<DeepPartial<Result<P, O>>>
>;

export type MockedModel<P extends ModelProp, O extends OperationName<P>> = { [K in O]: MockedOperation<P, K> };

/**
 * A mocked client: `const mockPrisma = { action: mockModel("action", …) } satisfies MockClient`.
 * The keys are checked against the client's models, so a model renamed in
 * schema.prisma is a compile error here too; otherwise the mock would keep
 * the old key and the route would find nothing under the new one at runtime.
 */
export type MockClient = { [P in ModelProp]?: Partial<MockedModel<P, OperationName<P>>> } & {
  [K in `$${string}`]?: unknown;
};

/** A mock of `prisma.<model>` with the given operations. */
export function mockModel<P extends ModelProp, O extends OperationName<P>>(
  _model: P,
  ...operations: O[]
): MockedModel<P, O> {
  return Object.fromEntries(operations.map((operation) => [operation, vi.fn()])) as MockedModel<P, O>;
}
