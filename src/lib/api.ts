/**
 * Types of what the API routes send to the browser, derived from the route
 * handlers themselves: `NextResponse.json(data)` carries the type of `data`,
 * so a field renamed or removed in a route changes the type the page sees,
 * and the compiler finds every page that still reads the old name.
 *
 * Pages import the named types below and read responses with `readJson`,
 * never with a bare `res.json()` (which is `any`). The imports of route
 * modules are type-only and vanish from the browser bundle.
 */
import type { NextResponse } from "next/server";
import type { POST as postAccountLookup } from "@/app/api/accounts/lookup/route";
import type { POST as postAccounts } from "@/app/api/accounts/route";
import type { GET as getActions, POST as postAction } from "@/app/api/actions/route";
import type { GET as getAction, PUT as putAction } from "@/app/api/actions/[id]/route";
import type { GET as getActionSignups } from "@/app/api/actions/[id]/signups/route";
import type { POST as postImport } from "@/app/api/actions/import/route";
import type { GET as getDistricts } from "@/app/api/districts/route";
import type { POST as postLoginLinks } from "@/app/api/login-links/route";
import type { POST as postLoginLinkLookup } from "@/app/api/login-links/lookup/route";
import type { POST as postPasswordLinkLookup } from "@/app/api/password-links/lookup/route";
import type { POST as postPasswordLinkRedeem } from "@/app/api/password-links/redeem/route";
import type { GET as getMe } from "@/app/api/me/route";
import type { GET as getMyChapters } from "@/app/api/me/chapters/route";
import type { GET as getMySignups } from "@/app/api/me/signups/route";
import type { GET as getMyTeams } from "@/app/api/me/teams/route";
import type { GET as getSettings, PUT as putSettings } from "@/app/api/platform/chapters/[id]/settings/route";
import type { POST as postChapter } from "@/app/api/platform/chapters/route";
import type { GET as getChapter } from "@/app/api/platform/chapters/[id]/route";
import type { POST as postSignups } from "@/app/api/signups/route";
import type { POST as postSignupLookup } from "@/app/api/signups/lookup/route";
import type { GET as getStatistics } from "@/app/api/statistics/route";
import type { GET as getTeams } from "@/app/api/teams/route";
import type { GET as getUsers, POST as postUsers } from "@/app/api/users/route";
import type { GET as getUser, PUT as putUser } from "@/app/api/users/[id]/route";
import type { POST as postUserPasswordLink } from "@/app/api/users/[id]/password-link/route";
import type { ApiErrorBody } from "@/lib/api-errors";

/** What JSON.stringify makes of a value: dates become ISO strings. */
export type Jsonify<T> = T extends Date
  ? string
  : T extends readonly (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

// Every route handler signature is assignable to this
type Handler = (...args: never[]) => unknown;
type BodyOf<R> = R extends NextResponse<infer B> ? B : never;

/** Every JSON body a route handler can send, as the browser receives it. */
export type ApiBody<H extends Handler> = Jsonify<BodyOf<Awaited<ReturnType<H>>>>;
/** The bodies of a successful response (everything but `{ error }`). */
export type ApiData<H extends Handler> = Exclude<ApiBody<H>, { error: unknown }>;
/** The error bodies (`{ error, code }`, after validation also `issues`). */
export type ApiError<H extends Handler> = Extract<ApiBody<H>, { error: unknown }>;

/**
 * `res.json()` with the type of what the route sends. For a route that can
 * fail, check `res.ok` first and read the error with `ApiError<…>`.
 */
export async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// Actions. Logged-in users get the full action, everyone else (and the
// public list) gets the public one without contact details.
type ActionListBody = ApiData<typeof getActions>[number];
export type ActionListItem = Extract<ActionListBody, { createdById: unknown }>;
export type PublicActionListItem = Exclude<ActionListBody, { createdById: unknown }>;
type ActionDetailBody = ApiData<typeof getAction>;
export type ActionDetail = Extract<ActionDetailBody, { createdById: unknown }>;
export type PublicActionDetail = Exclude<ActionDetailBody, { createdById: unknown }>;
/** What creating and editing an action answer */
export type SavedAction = ApiData<typeof postAction> | ApiData<typeof putAction>;
export type ActionSignup = ApiData<typeof getActionSignups>[number];
// Excel import: without the field "import" the route only validates (preview)
type ImportBody = ApiData<typeof postImport>;
export type ImportPreview = Extract<ImportBody, { results: unknown }>;
export type ImportDone = Exclude<ImportBody, { results: unknown }>;

// Sign-ups (public)
export type SignupResult = ApiData<typeof postSignups>;
export type SignupLookup = ApiData<typeof postSignupLookup>;

export type District = ApiData<typeof getDistricts>[number];
export type Settings = ApiData<typeof getSettings>;
export type SavedSettings = ApiData<typeof putSettings>;
/** One chapter, for platform admins; the list has the same fields */
export type PlatformChapter = ApiData<typeof getChapter>;
export type NewChapter = ApiData<typeof postChapter>;

// Teams: admins also get counts and the district
type TeamBody = ApiData<typeof getTeams>[number];
export type Team = Exclude<TeamBody, { _count: unknown }>;
export type AdminTeam = Extract<TeamBody, { _count: unknown }>;

// Login
export type LoginStep = ApiData<typeof postLoginLinks>;
export type LoginLinkInfo = ApiData<typeof postLoginLinkLookup>;
export type AccountLinkInfo = ApiData<typeof postAccountLookup>;
export type NewAccount = ApiData<typeof postAccounts>;
export type PasswordLinkInfo = ApiData<typeof postPasswordLinkLookup>;
export type PasswordLinkRedeemed = ApiData<typeof postPasswordLinkRedeem>;

// Users and own account
export type MyTeam = ApiData<typeof getMyTeams>[number];
// Admins get every member with all fields, experts the members of their teams. Platform admins are in both lists, without the details
type UserBody = ApiData<typeof getUsers>[number];
export type TeamMember = Exclude<UserBody, { _count: unknown }>;
export type AdminUser = Extract<UserBody, { _count: unknown }>;
export type AdminUserDetail = ApiData<typeof getUser>;
export type UpdatedUser = ApiData<typeof putUser>;
export type CreatedUser = ApiData<typeof postUsers>;
export type PasswordLinkSent = ApiData<typeof postUserPasswordLink>;
export type Me = ApiData<typeof getMe>;
export type MyChapter = ApiData<typeof getMyChapters>[number];
export type MySignup = ApiData<typeof getMySignups>[number];
export type Statistics = ApiData<typeof getStatistics>;

/**
 * Error body of any route, as pages read it: the code and the rejected
 * fields. The English `error` message is left out on purpose: pages show
 * text from apiErrorText() in src/lib/error-text.ts.
 */
export type ErrorBody = Partial<Omit<ApiErrorBody, "error">>;
