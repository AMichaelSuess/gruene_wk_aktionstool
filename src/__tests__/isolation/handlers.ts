/**
 * What the isolation test sends to every handler. Each one is called in chapter A,
 * first with the IDs of chapter B as every role, then as a check of the test itself
 * with those of A. `security/isolation-list.test.ts` fails for a handler that is
 * missing here, in every build.
 */
import { CONSENT_VERSIONS } from "@/lib/consent";

/** The rows of one chapter that a request can name */
export interface Rows {
  district: string;
  team: string;
  teamName: string;
  /** Without members and actions */
  emptyTeam: string;
  action: string;
  signup: string;
  cancelToken: string;
  /** Someone who belongs to this chapter only */
  user: string;
  /** Someone who signed up in this chapter only */
  email: string;
  /** Links to that address, which has no account */
  loginToken: string;
  accountToken: string;
  /** Link to choose a password, for `user` */
  passwordToken: string;
  /** Login link of this chapter, for someone who belongs to the other one only */
  joinToken: string;
}

export type Role = "anonymous" | "volunteer" | "expert" | "admin" | "platformAdmin";

export interface Call {
  params?: Record<string, string>;
  query?: string;
  body?: unknown;
  /** An upload with one row, for this team */
  importFor?: { teamName: string; teamId: string };
}

interface Tested {
  /** Who gets an answer with data of chapter A when they name its rows */
  as: Role;
  calls: (rows: Rows) => Call[];
  /** The answer (or an email) then contains text of chapter A; false for handlers that only confirm */
  shows?: false;
  /** The actions of both chapters are cancelled before the calls */
  cancelled?: true;
}
/** Why there is nothing to test */
interface NotTested {
  because: string;
}

const LATER = "2099-06-01";
const action = (rows: Rows) => ({
  title: "Changed title",
  date: LATER,
  startTime: "10:00",
  endTime: "12:00",
  address: "Turmstraße 1, Berlin",
  latitude: 52.5,
  longitude: 13.4,
  districtId: rows.district,
  category: "OTHER",
  contactName: "Kim Contact",
  contactEmail: "contact@example.org",
  contactPhone: "030 123456",
  teamIds: [rows.team],
});
const person = { firstName: "Changed", lastName: "Name", phone: "0170 1234567" };
const id = (value: string) => ({ params: { id: value } });

const ACCOUNT_ONLY = "only touches the account of the person, which is the same in every chapter";

const PLATFORM = "manages any chapter on purpose, for platform admins only; tested in handlers.db.ts";

const ALL_CHAPTERS = "works on every chapter; handlers.db.ts tests that it doesn't mix them";

export const HANDLERS: Record<string, Tested | NotTested> = {
  "GET /api/actions": {
    as: "admin",
    calls: (r) => [{ query: `actions=${r.action}` }, { query: `teamId=${r.team}` }, { query: `actions=${r.action}&public=true` }, {}],
  },
  "POST /api/actions": {
    as: "admin",
    // Each reference alone, and the own IDs of a chapter in the body
    calls: (r) => [
      { body: { ...action(r), teamIds: [] } },
      { body: { ...action(r), districtId: null } },
      { body: action(r) },
    ],
    shows: false,
  },
  "PATCH /api/actions": { as: "admin", calls: (r) => [{ body: { ids: [r.action], category: "OTHER" } }], shows: false },
  "GET /api/actions/[id]": { as: "admin", calls: (r) => [id(r.action)] },
  "PUT /api/actions/[id]": { as: "admin", calls: (r) => [{ ...id(r.action), body: action(r) }], shows: false },
  "DELETE /api/actions/[id]": { as: "admin", calls: (r) => [id(r.action)], shows: false },
  "GET /api/actions/[id]/calendar": { as: "anonymous", calls: (r) => [id(r.action)] },
  "GET /api/actions/[id]/calendar/google": { as: "anonymous", calls: (r) => [id(r.action)] },
  "POST /api/actions/[id]/cancel": { as: "admin", calls: (r) => [id(r.action)] },
  "POST /api/actions/[id]/reactivate": { as: "admin", calls: (r) => [id(r.action)], cancelled: true },
  "GET /api/actions/[id]/signups": { as: "admin", calls: (r) => [id(r.action)] },
  "DELETE /api/actions/[id]/signups/[signupId]": {
    as: "admin",
    calls: (r) => [{ params: { id: r.action, signupId: r.signup } }],
    shows: false,
  },
  "GET /api/actions/export": {
    as: "admin",
    calls: (r) => [{ query: `teamId=${r.team}` }, { query: "format=txt" }, {}],
  },
  "POST /api/actions/import": {
    as: "admin",
    calls: (r) => [{ importFor: { teamName: "", teamId: r.team } }, { importFor: { teamName: r.teamName, teamId: "" } }],
    shows: false,
  },
  "GET /api/actions/import-template": { as: "admin", calls: () => [{}] },
  "POST /api/signups": {
    as: "anonymous",
    calls: (r) => [{ body: { actionIds: [r.action], ...person, email: "new@example.org", privacy: true } }],
  },
  "GET /api/signups/export": {
    as: "admin",
    calls: (r) => [{ query: `actionId=${r.action}` }, { query: `teamId=${r.team}` }, { query: `districtId=${r.district}` }, { query: "format=txt" }],
  },
  "POST /api/signups/lookup": { as: "anonymous", calls: (r) => [{ body: { token: r.cancelToken } }] },
  "POST /api/signups/unsubscribe": { as: "anonymous", calls: (r) => [{ body: { token: r.cancelToken } }], shows: false },
  "GET /api/statistics": { as: "admin", calls: () => [{}] },
  "GET /api/statistics/export": { as: "admin", calls: () => [{}] },
  "GET /api/districts": { as: "anonymous", calls: () => [{}] },
  "GET /api/teams": { as: "admin", calls: () => [{}] },
  "POST /api/teams": { as: "admin", calls: (r) => [{ body: { name: "New team", districtId: r.district } }] },
  "PUT /api/teams/[id]": { as: "admin", calls: (r) => [{ ...id(r.team), body: { name: "Changed", districtId: r.district } }] },
  "DELETE /api/teams/[id]": { as: "admin", calls: (r) => [id(r.emptyTeam)], shows: false },

  "GET /api/me/teams": { as: "expert", calls: () => [{}] },
  "GET /api/me/signups": { as: "volunteer", calls: () => [{}] },
  "PATCH /api/me/signups/[signupId]": {
    as: "volunteer",
    calls: (r) => [{ params: { signupId: r.signup }, body: { ...person, applyToAll: true } }],
    shows: false,
  },
  "DELETE /api/me/signups/[signupId]": { as: "volunteer", calls: (r) => [{ params: { signupId: r.signup } }], shows: false },

  "POST /api/accounts/lookup": { as: "anonymous", calls: (r) => [{ body: { token: r.accountToken } }] },
  "POST /api/login-links/lookup": { as: "anonymous", calls: (r) => [{ body: { token: r.loginToken } }] },
  "POST /api/login-links": { as: "anonymous", calls: (r) => [{ body: { email: r.email } }], shows: false },
  "POST /api/accounts": { as: "anonymous", calls: (r) => [{ body: { ...person, token: r.accountToken, consent: CONSENT_VERSIONS.en } }], shows: false },

  "POST /api/accounts/join": { as: "anonymous", calls: (r) => [{ body: { token: r.joinToken, consent: CONSENT_VERSIONS.en } }], shows: false },
  "POST /api/password-links/lookup": { as: "anonymous", calls: (r) => [{ body: { token: r.passwordToken } }], shows: false },
  "POST /api/password-links/redeem": {
    as: "anonymous",
    calls: (r) => [{ body: { token: r.passwordToken, newPassword: "a-new-password", consent: CONSENT_VERSIONS.en } }],
    shows: false,
  },

  "GET /api/users": { as: "admin", calls: () => [{}] },
  "POST /api/users": {
    as: "admin",
    calls: (r) => [{ body: { firstName: "New", lastName: "Person", email: "new@example.org", role: "EXPERT", teamIds: [r.team] } }],
  },
  "GET /api/users/[id]": { as: "admin", calls: (r) => [id(r.user)] },
  "PUT /api/users/[id]": { as: "admin", calls: (r) => [{ ...id(r.user), body: { teamIds: [r.team] } }] },
  "DELETE /api/users/[id]": { as: "admin", calls: (r) => [id(r.user)], shows: false },
  "POST /api/users/[id]/password-link": { as: "admin", calls: (r) => [id(r.user)] },

  "GET /api/platform/chapters": { because: PLATFORM },
  "POST /api/platform/chapters": { because: PLATFORM },
  "GET /api/platform/chapters/[id]": { because: PLATFORM },
  "PUT /api/platform/chapters/[id]/status": { because: PLATFORM },
  "GET /api/platform/chapters/[id]/settings": { because: PLATFORM },
  "PUT /api/platform/chapters/[id]/settings": { because: PLATFORM },

  "POST /api/cron/cleanup-signups": { because: ALL_CHAPTERS },
  "POST /api/cron/daily-summary": { because: ALL_CHAPTERS },
  "POST /api/cron/send-reminders": { because: ALL_CHAPTERS },
  "POST /api/cron/cleanup-accounts": { because: "goes through the accounts, not the chapters; cleanup-accounts.test.ts tests it" },

  "GET /api/me": { because: ACCOUNT_ONLY },
  "PATCH /api/me": { because: ACCOUNT_ONLY },
  "DELETE /api/me": { because: "deletes the account in every chapter, as the page says; volunteer-accounts.test.ts tests who may" },
  "GET /api/me/chapters": { because: "names the other chapters of the person, that is what it is for; tested in handlers.db.ts" },
  "PUT /api/me/language": { because: ACCOUNT_ONLY },
  "PUT /api/me/password": { because: ACCOUNT_ONLY },
  "POST /api/accounts/keep": { because: ACCOUNT_ONLY },
  "GET /api/auth/[...nextauth]": { because: "Auth.js itself; jwt-invalidation.test.ts tests that a session counts in one chapter only" },
  "POST /api/auth/[...nextauth]": { because: "Auth.js itself; jwt-invalidation.test.ts tests that a session counts in one chapter only" },
  "GET /api/health": { because: "reads no data" },
};
