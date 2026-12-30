import { z } from "zod";
import { normalizeHost } from "@/lib/hosts";
import { LOCALES } from "@/i18n/locales";
import { CATEGORY_VALUES } from "@/lib/categories";
import { rule, type ValidationRule } from "@/lib/api-errors";
import { CONSENT_VERSIONS } from "@/lib/consent";
import { DESCRIPTION_MAX } from "@/lib/description";
import { todayInBerlin } from "@/lib/action-time";

// Email addresses are always stored/compared trimmed and lowercased,
// so that e.g. "Max@Domain.de" and "max@domain.de" are treated as the same address
// ("Meine Anmeldungen" finds the signups of an account by its address).
const emailSchema = () =>
  z.string().trim().toLowerCase().max(254, rule("emailTooLong")).email(rule("invalidEmail"));

// Passwords of managed accounts. bcrypt ignores everything after 72 bytes,
// so longer passwords would only seem stronger (umlauts count as 2 bytes).
const passwordSchema = z
  .string()
  .min(12, rule("tooShort"))
  .refine((pw) => new TextEncoder().encode(pw).length <= 72, {
    message: rule("tooLong"),
    params: { limit: 72 },
  });

// No line breaks or other control characters in public free-text names:
// they end up line by line in the Signal text export experts paste into chats.
const NO_CONTROL_CHARACTERS = /^[^\p{Cc}]*$/u;

// Single-line free text (names, titles, addresses) with a length limit
const singleLine = (min: number, max: number, minRule: ValidationRule = "tooShort") =>
  z
    .string()
    .trim()
    .min(min, minRule)
    .max(max, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks"));

// Optional multi-line text such as the description of an action. Line breaks
// (normalized to \n) and tabs are allowed, other control characters are not.
// An empty field is stored as null.
const MULTI_LINE_WITHOUT_CONTROL_CHARACTERS = /^(?:[^\p{Cc}]|[\n\t])*$/u;
const multiLineOptional = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").trim())
    .pipe(
      z
        .string()
        .max(max, rule("tooLong"))
        .regex(MULTI_LINE_WITHOUT_CONTROL_CHARACTERS, rule("invalidCharacters"))
    )
    .transform((s) => s || null)
    .optional()
    .nullable();

// Consent to having an account: the version of the text the person has seen, so
// a page from before a new wording can't agree to the new one. The language doesn't matter
const consentSchema = z.enum(CONSENT_VERSIONS, { error: rule("required") });

// The language of the page, for the emails that follow. A page that was opened
// before it could say so must keep working, so a missing or unknown one is no error
const localeSchema = z.enum(LOCALES).optional().catch(undefined);

// Team IDs in forms; bounded so a request cannot carry huge lists
const teamIdsSchema = z.array(z.string().max(40)).max(50, rule("tooMany"));

// First step of the login: the address the login link is sent to
export const loginLinkSchema = z.object({
  email: emailSchema(),
  locale: localeSchema,
});

/** ADMIN_EMAIL, see src/lib/first-admin.ts */
export const firstAdminSchema = emailSchema();

// Name of an account. Some people have only one, so the last name may be empty
const nameFields = {
  firstName: singleLine(2, 100),
  lastName: singleLine(0, 100),
};

// The choice on the account page
export const languageSchema = z.object({ locale: z.enum(LOCALES, { error: rule("invalid") }) });

// Admins create only staff. Volunteers create their account themselves,
// because it needs their consent
export const userSchema = z.object({
  ...nameFields,
  email: emailSchema(),
  role: z.enum(["ADMIN", "EXPERT"]),
  teamIds: teamIdsSchema.optional().default([]),
});

export const userUpdateSchema = z.object({
  id: z.string().min(1, rule("missing")),
  firstName: nameFields.firstName.optional(),
  lastName: nameFields.lastName.optional(),
  email: emailSchema().optional(),
  role: z.enum(["ADMIN", "EXPERT", "VOLUNTEER"]).optional(),
  active: z.boolean().optional(),
  teamIds: teamIdsSchema.optional(),
});

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;


// Link "Konto behalten" from the notice about an inactive account
export const keepAccountSchema = z.object({
  token: z.string().min(1, rule("missing")).max(200, rule("tooLong")),
});

// Choose a password with the link from an invitation or reset
export const passwordLinkSchema = z.object({
  token: z.string().min(1, rule("missing")).max(128, rule("tooLong")),
  newPassword: passwordSchema,
  // Only needed from people who haven't agreed yet, the route checks that
  consent: consentSchema.optional(),
});

// Change your own password (all logged-in roles)
export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, rule("required")).max(200, rule("tooLong")),
    newPassword: passwordSchema,
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: rule("passwordUnchanged"),
    path: ["newPassword"],
  });

export const teamSchema = z.object({
  name: singleLine(2, 100),
  districtId: z.string().optional().nullable(),
});

// Fields of an action; the date rule differs between creating and editing
const actionFields = z.object({
  title: singleLine(3, 200),
  // If the field is missing when editing, the description stays unchanged
  description: multiLineOptional(DESCRIPTION_MAX),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, rule("dateFormat")),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  address: singleLine(5, 300),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  // null = all districts; must be chosen deliberately, a missing field is an error
  districtId: z
    .string({ error: rule("required") })
    .min(1, rule("required"))
    .nullable(),
  category: z.enum(CATEGORY_VALUES, { error: rule("required") }),
  contactName: singleLine(2, 100, rule("required")),
  contactEmail: emailSchema(),
  contactPhone: singleLine(5, 50, rule("required")),
  maxParticipants: z.number().int(rule("notPositive")).positive(rule("notPositive")).optional().nullable(),
  // If the field is missing when editing, the team assignment stays unchanged
  teamIds: teamIdsSchema.optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: rule("endBeforeStart"), path: ["endTime"] }
);

// Actions for today are allowed: short-notice actions should be possible to enter too
export const actionSchema = actionFields.refine(
  (data) => data.date >= todayInBerlin(),
  { message: rule("dateInPast"), path: ["date"] }
);

/**
 * When editing, the previous date may stay even if the day has come or
 * passed: the meeting point or the contact are most likely to change on the
 * day of the action, and later corrections should be possible. Only a new
 * date must not be in the past.
 */
export function actionUpdateSchema(previousDate: string) {
  return actionFields.refine(
    (data) => data.date === previousDate || data.date >= todayInBerlin(),
    { message: rule("dateInPast"), path: ["date"] }
  );
}

const phoneSchema = z
  .string()
  .refine((val) => !val || /^[\d\s+\-()\/]{6,20}$/.test(val), { message: rule("invalidPhone") })
  .optional()
  .nullable();
const signalNameSchema = z
  .string()
  .refine((val) => !val || /^[a-zA-Z0-9_]{2,32}\.\d+$/.test(val), { message: rule("invalidSignalName") })
  .optional()
  .nullable();
// Contacts must be able to reach everyone who signed up
const hasPhoneOrSignal = (data: { phone?: string | null; signalName?: string | null }) => !!data.phone || !!data.signalName;
const PHONE_OR_SIGNAL = { message: rule("phoneOrSignal"), path: ["phone"] };

export const signupSchema = z.object({
  actionIds: z
    .array(z.string().max(40))
    .min(1, rule("required"))
    .max(100, rule("tooMany")),
  firstName: singleLine(2, 100),
  lastName: singleLine(2, 100),
  email: emailSchema(),
  phone: phoneSchema,
  signalName: signalNameSchema,
  privacy: z.literal(true, {
    error: rule("required"),
  }),
  honeypot: z.string().max(0).optional(),
  locale: localeSchema,
}).refine(hasPhoneOrSignal, PHONE_OR_SIGNAL);

// Change an own signup, optionally all others that are still to come too
export const mySignupSchema = z.object({
  firstName: singleLine(2, 100),
  lastName: singleLine(2, 100),
  phone: phoneSchema,
  signalName: signalNameSchema,
  applyToAll: z.boolean().optional().default(false),
}).refine(hasPhoneOrSignal, PHONE_OR_SIGNAL);

// Own name and contact details in "Mein Konto" (all logged-in roles). Phone and
// Signal name are voluntary here
export const accountSchema = z.object({
  ...nameFields,
  phone: phoneSchema,
  signalName: signalNameSchema,
});

// "Konto anlegen"
export const newAccountSchema = accountSchema.extend({
  token: z.string().min(1, rule("missing")).max(128, rule("tooLong")),
  consent: consentSchema,
  locale: localeSchema,
});

// "Konto hier auch nutzen": someone with an account from another chapter
export const joinSchema = z.object({
  token: z.string().min(1, rule("missing")).max(128, rule("tooLong")),
  consent: consentSchema,
});

export const excelRowSchema = z.object({
  title: singleLine(1, 200, rule("missing")),
  description: multiLineOptional(DESCRIPTION_MAX),
  date: z.string().min(1, rule("missing")),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, rule("timeFormat")),
  address: singleLine(1, 300, rule("missing")),
  // The upload route first matches the name or number from the file to an existing entry
  // null = "alle" in the file
  district: z.number({ error: rule("unknownDistrict") }).int().positive().nullable(),
  category: z.enum(CATEGORY_VALUES, { error: rule("invalidCategory") }),
  contactName: singleLine(1, 100, rule("missing")),
  contactEmail: emailSchema(),
  contactPhone: singleLine(1, 50, rule("missing")),
  maxParticipants: z.number().int(rule("notPositive")).positive(rule("notPositive")).optional().nullable(),
  // Team names from the optional "Teams" column; empty = selection when uploading
  teams: z.array(z.string().max(100, rule("tooLong"))).max(50, rule("tooMany")).optional(),
}).refine(
  (data) => data.startTime < data.endTime,
  { message: rule("endBeforeStart"), path: ["endTime"] }
);

export const bulkCategorySchema = z.object({
  ids: z
    .array(z.string().max(40))
    .min(1, rule("required"))
    .max(1000, rule("tooMany")),
  category: z.enum(CATEGORY_VALUES, { error: rule("required") }),
});

const hostnameSchema = z
  .string({ error: rule("required") })
  .trim()
  .min(1, rule("required"))
  .transform((value, ctx) => {
    const hostname = normalizeHost(value);
    if (hostname) return hostname;
    ctx.addIssue({ code: "custom", message: rule("invalidHostname") });
    return z.NEVER;
  });

const allDifferent = (values: unknown[]) => new Set(values).size === values.length;

/** A new chapter; everything else follows while it is a draft */
export const newChapterSchema = z.object({
  fullName: singleLine(2, 200),
  shortName: singleLine(2, 80),
  hostname: hostnameSchema,
});

export const chapterStatusSchema = z.object({ status: z.enum(["LIVE", "ARCHIVED"]) });

/** The addresses of a chapter, saved together with its settings. Only a draft may have none */
export const addressesSchema = z
  .object({ mainAddress: hostnameSchema.nullable(), otherAddresses: z.array(hostnameSchema).max(19, rule("tooMany")) })
  .superRefine(({ mainAddress, otherAddresses }, ctx) => {
    if (mainAddress === null && otherAddresses.length > 0) ctx.addIssue({ code: "custom", path: ["mainAddress"], message: rule("required") });
    if (!allDifferent([mainAddress, ...otherAddresses])) ctx.addIssue({ code: "custom", path: ["otherAddresses"], message: rule("duplicateEntry") });
  });

/** All districts of a chapter, saved together with its settings */
export const districtsSchema = z.object({
  districts: z
    .array(z.object({ number: z.number().int(rule("notPositive")).positive(rule("notPositive")).max(100_000, rule("invalid")), name: singleLine(2, 100) }))
    .max(200, rule("tooMany"))
    .refine((districts) => allDifferent(districts.map(({ number }) => number)), rule("duplicateEntry")),
});

export type UserInput = z.infer<typeof userSchema>;
export type TeamInput = z.infer<typeof teamSchema>;
export type ActionInput = z.infer<typeof actionSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ExcelRowInput = z.infer<typeof excelRowSchema>;
export type BulkCategoryInput = z.infer<typeof bulkCategorySchema>;
export type DistrictInput = z.infer<typeof districtsSchema>["districts"][number];
