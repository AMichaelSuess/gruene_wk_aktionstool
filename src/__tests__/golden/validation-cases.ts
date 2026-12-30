/**
 * Invalid inputs for every input schema, one broken field (or rule) per case.
 * validation-messages.test.ts records the text a person sees for each of them.
 */

import type { ValidationIssue } from "@/lib/api-errors";

const FUTURE = "2099-06-01";

const ACTION = {
  title: "Infostand am Markt",
  description: "Flyer verteilen",
  date: FUTURE,
  startTime: "10:00",
  endTime: "12:00",
  address: "Turmstraße 75, 10551 Berlin",
  districtId: "district-1",
  category: "INFO_STAND",
  contactName: "Anna Beispiel",
  contactEmail: "anna@example.org",
  contactPhone: "030 1234567",
  maxParticipants: 5,
  teamIds: [],
};

const SIGNUP = {
  actionIds: ["action-1"],
  firstName: "Anna",
  lastName: "Beispiel",
  email: "anna@example.org",
  phone: "030 1234567",
  signalName: null,
  privacy: true,
};

const USER = { firstName: "Anna", lastName: "Beispiel", email: "anna@example.org", role: "EXPERT" };

const EXCEL_ROW = {
  title: "Infostand am Markt",
  description: "Flyer verteilen",
  date: "01.06.2099",
  startTime: "10:00",
  endTime: "12:00",
  address: "Turmstraße 75, 10551 Berlin",
  district: 1,
  category: "INFO_STAND",
  contactName: "Anna Beispiel",
  contactEmail: "anna@example.org",
  contactPhone: "030 1234567",
  maxParticipants: 5,
};

export type SchemaName =
  | "action"
  | "actionUpdate"
  | "signup"
  | "user"
  | "userUpdate"
  | "account"
  | "mySignup"
  | "newAccount"
  | "passwordLink"
  | "passwordChange"
  | "team"
  | "excelRow"
  | "bulkCategory"
  | "districts";

export interface ValidationCase {
  name: string;
  schema: SchemaName;
  input: Record<string, unknown>;
}

const long = (n: number) => "x".repeat(n);

function cases(schema: SchemaName, base: Record<string, unknown>, changes: Record<string, Record<string, unknown>>) {
  return Object.entries(changes).map(([name, change]) => ({
    name: `${schema}: ${name}`,
    schema,
    input: { ...base, ...change },
  }));
}

export const VALIDATION_CASES: ValidationCase[] = [
  ...cases("action", ACTION, {
    "title too short": { title: "ab" },
    "title too long": { title: long(201) },
    "title with line break": { title: "Info\nstand" },
    "description too long": { description: long(5001) },
    "description with control character": { description: "Flyer\u0007" },
    "date in wrong format": { date: "01.06.2099" },
    "date in the past": { date: "2020-01-01" },
    "start time in wrong format": { startTime: "10 Uhr" },
    "end time in wrong format": { endTime: "12" },
    "end before start": { startTime: "12:00", endTime: "10:00" },
    "address too short": { address: "Weg" },
    "district missing": { districtId: undefined },
    "district empty": { districtId: "" },
    "category missing": { category: undefined },
    "category unknown": { category: "PARTY" },
    "contact name empty": { contactName: "" },
    "contact name too long": { contactName: long(101) },
    "contact email invalid": { contactEmail: "anna" },
    "contact email too long": { contactEmail: `${long(250)}@example.org` },
    "contact phone empty": { contactPhone: "" },
    "max participants zero": { maxParticipants: 0 },
    "too many teams": { teamIds: Array.from({ length: 51 }, (_, i) => `team-${i}`) },
  }),
  ...cases("actionUpdate", ACTION, {
    "new date in the past": { date: "2020-01-02" },
  }),
  ...cases("signup", SIGNUP, {
    "no action": { actionIds: [] },
    "too many actions": { actionIds: Array.from({ length: 101 }, (_, i) => `action-${i}`) },
    "first name too short": { firstName: "A" },
    "first name too long": { firstName: long(101) },
    "first name with line break": { firstName: "An\nna" },
    "last name too short": { lastName: "B" },
    "last name with line break": { lastName: "Bei\nspiel" },
    "email invalid": { email: "anna@" },
    "phone invalid": { phone: "abc" },
    "signal name invalid": { phone: null, signalName: "anna" },
    "neither phone nor signal": { phone: "", signalName: "" },
    "privacy not accepted": { privacy: false },
  }),
  ...cases("user", USER, {
    "first name too short": { firstName: "A" },
    "last name too long": { lastName: long(101) },
    "email invalid": { email: "anna" },
    "role unknown": { role: "OWNER" },
  }),
  ...cases("userUpdate", { id: "user-1" }, {
    "id missing": { id: "" },
    "first name too long": { firstName: long(101) },
  }),
  ...cases("account", { firstName: "Anna", lastName: "", phone: "", signalName: "" }, {
    "first name too short": { firstName: "A" },
    "first name with line break": { firstName: "An\nna" },
    "last name too long": { lastName: long(101) },
    "phone invalid": { phone: "abc" },
    "signal name without number": { signalName: "anna" },
  }),
  ...cases("mySignup", { firstName: "Anna", lastName: "Beispiel", phone: "030 1234567" }, {
    "last name too short": { lastName: "B" },
    "neither phone nor signal name": { phone: "" },
  }),
  ...cases("newAccount", { token: "abc", firstName: "Anna", lastName: "", phone: "", signalName: null, consent: "2027-01" }, {
    "first name empty": { firstName: "" },
    "first name too short": { firstName: "A" },
    "first name with line break": { firstName: "An\nna" },
    "last name too long": { lastName: long(101) },
    "phone invalid": { phone: "abc" },
    "signal name without number": { signalName: "anna" },
    "consent missing": { consent: undefined },
    "consent to an older text": { consent: "2020-01" },
  }),
  ...cases("passwordLink", { token: "abc", newPassword: "new-password-1" }, {
    "password too short": { newPassword: "short" },
    "password too long in bytes": { newPassword: "ä".repeat(40) },
    "consent not given": { consent: "" },
  }),
  ...cases("passwordChange", { currentPassword: "old-password-1", newPassword: "new-password-1" }, {
    "current password missing": { currentPassword: "" },
    "new password too short": { newPassword: "short" },
    "new password same as current": { newPassword: "old-password-1" },
  }),
  ...cases("team", { name: "Team Moabit" }, {
    "name too short": { name: "T" },
    "name with line break": { name: "Team\nMoabit" },
  }),
  ...cases("excelRow", EXCEL_ROW, {
    "title missing": { title: "" },
    "title too long": { title: long(201) },
    "date missing": { date: "" },
    "start time in wrong format": { startTime: "10 Uhr" },
    "end before start": { startTime: "12:00", endTime: "10:00" },
    "address missing": { address: "" },
    "category unknown": { category: "PARTY" },
    "contact name missing": { contactName: "" },
    "contact name too long": { contactName: long(101) },
    "contact email invalid": { contactEmail: "anna" },
    "contact phone missing": { contactPhone: "" },
    "too many teams": { teams: Array.from({ length: 51 }, (_, i) => `Team ${i}`) },
  }),
  ...cases("bulkCategory", { ids: ["action-1"], category: "INFO_STAND" }, {
    "no action": { ids: [] },
    "too many actions": { ids: Array.from({ length: 1001 }, (_, i) => `action-${i}`) },
    "category unknown": { category: "PARTY" },
  }),
  ...cases("districts", { districts: [{ number: 1, name: "Moabit" }] }, {
    "name too short": { districts: [{ number: 1, name: "M" }] },
    "number zero": { districts: [{ number: 0, name: "Moabit" }] },
    "number twice": { districts: [{ number: 1, name: "Moabit" }, { number: 1, name: "Mitte" }] },
  }),
];

/** Errors POST /api/actions/import adds to a row after the schema check */
export const IMPORT_ROW_ISSUES: ValidationIssue[] = [
  { field: "district", rule: "missing" },
  {
    field: "district",
    rule: "unknownDistrict",
    value: "Wedding",
    districts: [
      { number: 1, name: "Mitte" },
      { number: 2, name: "Moabit" },
    ],
  },
  { field: "date", rule: "dateInPast" },
  { field: "teams", rule: "unknownTeam", value: "Team Nirgendwo" },
  { field: "title", rule: "duplicate" },
];
