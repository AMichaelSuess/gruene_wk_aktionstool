import { z } from "zod";
import { CATEGORY_VALUES } from "@/lib/categories";
import { rule, type ValidationRule } from "@/lib/api-errors";
import { DESCRIPTION_MAX } from "@/lib/description";
import { todayInBerlin } from "@/lib/action-time";

// Email addresses are always stored/compared trimmed and lowercased,
// so that e.g. "Max@Domain.de" and "max@domain.de" are treated as the same address
// (see: signups missing from the "Meine Aktionen" overview email because of letter case).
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

// Team IDs (cuids) in forms; bounded so a request cannot carry huge lists
const teamIdsSchema = z.array(z.string().max(40)).max(50, rule("tooMany"));

// First step of the login: the address the login link is sent to
export const loginLinkSchema = z.object({
  email: emailSchema(),
});

export const userSchema = z.object({
  name: singleLine(2, 100),
  email: emailSchema(),
  role: z.enum(["ADMIN", "EXPERT"]),
  teamIds: teamIdsSchema.optional().default([]),
});

export const userUpdateSchema = z.object({
  id: z.string().min(1, rule("missing")),
  name: singleLine(2, 100).optional(),
  email: emailSchema().optional(),
  role: z.enum(["ADMIN", "EXPERT"]).optional(),
  active: z.boolean().optional(),
  teamIds: teamIdsSchema.optional(),
});

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

// Change your own name (all logged-in roles)
export const accountSchema = z.object({
  name: singleLine(2, 100),
});

// Choose a password with the link from an invitation or reset
export const passwordLinkSchema = z.object({
  token: z.string().min(1, rule("missing")).max(128, rule("tooLong")),
  newPassword: passwordSchema,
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

export const signupSchema = z.object({
  actionIds: z
    .array(z.string().max(40))
    .min(1, rule("required"))
    .max(100, rule("tooMany")),
  firstName: z
    .string()
    .trim()
    .min(2, rule("tooShort"))
    .max(100, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks")),
  lastName: z
    .string()
    .trim()
    .min(2, rule("tooShort"))
    .max(100, rule("tooLong"))
    .regex(NO_CONTROL_CHARACTERS, rule("lineBreaks")),
  email: emailSchema(),
  phone: z
    .string()
    .refine(
      (val) => !val || /^[\d\s+\-()\/]{6,20}$/.test(val),
      { message: rule("invalidPhone") }
    )
    .optional()
    .nullable(),
  signalName: z
    .string()
    .refine(
      (val) => !val || /^[a-zA-Z0-9_]{2,32}\.\d+$/.test(val),
      { message: rule("invalidSignalName") }
    )
    .optional()
    .nullable(),
  privacy: z.literal(true, {
    error: rule("required"),
  }),
  honeypot: z.string().max(0).optional(),
}).refine(
  (data) => (data.phone && data.phone.length > 0) || (data.signalName && data.signalName.length > 0),
  { message: rule("phoneOrSignal"), path: ["phone"] }
);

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

export const districtUpdateSchema = z.object({
  id: z.string().min(1, rule("missing")),
  name: singleLine(2, 100),
  number: z.number().int(rule("notPositive")).positive(rule("notPositive")),
});

export type UserInput = z.infer<typeof userSchema>;
export type TeamInput = z.infer<typeof teamSchema>;
export type ActionInput = z.infer<typeof actionSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ExcelRowInput = z.infer<typeof excelRowSchema>;
export type BulkCategoryInput = z.infer<typeof bulkCategorySchema>;
export type DistrictUpdateInput = z.infer<typeof districtUpdateSchema>;
