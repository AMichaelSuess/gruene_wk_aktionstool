/**
 * Reads a route handler's JSON response with the type the handler declares.
 *
 * `const data = await jsonOf(await GET(req))`: `data` has every field of
 * every body the route can send (the success variants and `{ error }`)
 * merged into one object, so a test can read `data.error` and `data.titel`
 * alike, but not a field no variant has. A field renamed in a route is then
 * a compile error in the tests that still read the old name. List routes
 * give an array of such merged items.
 *
 * The fields are not optional: the type checks names, not which variant was
 * sent; the assertions do that.
 */
import type { NextResponse } from "next/server";
import type { Jsonify } from "@/lib/api";

type Keys<U> = U extends unknown ? keyof U : never;
type ValueOf<U, K extends PropertyKey> = U extends unknown ? (K extends keyof U ? U[K] : never) : never;
type Merge<U> = { [K in Keys<U>]: ValueOf<U, K> };

type Objects<U> = Exclude<U, readonly unknown[]>;
type Arrays<U> = Extract<U, readonly unknown[]>;

/** The body variants `U` merged; arrays become arrays of merged items. */
export type AnyBody<U> = ([Objects<U>] extends [never] ? unknown : Merge<Objects<U>>) &
  ([Arrays<U>] extends [never] ? unknown : Merge<Arrays<U>[number]>[]);

// Distributes over a union of responses (inferring `NextResponse<T>` from
// one would pick a single variant)
type BodyOf<R> = R extends NextResponse<infer B> ? B : never;

export async function jsonOf<R extends NextResponse<unknown>>(res: R): Promise<AnyBody<Jsonify<BodyOf<R>>>> {
  return (await res.json()) as AnyBody<Jsonify<BodyOf<R>>>;
}
