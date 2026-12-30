/**
 * The errors the API sends. An error response is
 * `{ error: <English message>, code: <ApiErrorCode> }`; a validation error adds
 * `issues`, one per rejected field. The message is for developers and logs:
 * pages show their own text for the code (src/lib/error-text.ts).
 *
 * Shared by route handlers and pages, so this module imports nothing from the
 * server.
 */

export const API_ERRORS = {
  unauthorized: "Not signed in",
  forbidden: "Access denied",
  rateLimited: "Too many requests, try again later",
  emailRateLimited: "Too many requests for this email address, try again later",
  passwordRateLimited: "Too many failed attempts, try again in 15 minutes",
  bodyTooLarge: "Request body too large",
  invalidRequest: "Invalid request",
  validation: "Validation failed",
  serverError: "Internal server error",
  alreadyRunning: "The job is already running",
  actionNotFound: "Action not found",
  actionUnavailable: "Action is cancelled or has already started",
  actionStarted: "The action has already started",
  actionFull: "Action is full",
  signupFailed: "Signup failed",
  signupNotFound: "Signup not found",
  signupLocked: "The action has already started",
  invalidUnsubscribeLink: "Invalid unsubscribe link",
  invalidEmail: "Invalid email address",
  invalidLoginLink: "Invalid or expired login link",
  invalidPasswordLink: "Invalid or expired password link",
  invalidKeepLink: "Invalid or used link to keep an account",
  userNotFound: "User not found",
  noPasswordLogin: "This account logs in without a password",
  staffCannotDeleteSelf: "Experts and admins cannot delete their own account",
  userInactive: "The account is inactive",
  cannotResetOwnPassword: "You change your own password with the current one",
  emailTaken: "A user with this email address already exists",
  cannotChangeOwnRole: "You cannot remove your own admin role or deactivate yourself",
  cannotDeleteSelf: "You cannot delete yourself",
  isPlatformAdmin: "Platform admins already have access to every chapter",
  accountInOtherChapter: "The account also belongs to another chapter, only a platform admin can change its name or address",
  wrongPassword: "The current password is wrong",
  teamNotFound: "Team not found",
  teamInUse: "The team still has members or actions",
  unknownTeam: "At least one selected team does not exist",
  unknownDistrict: "The selected district does not exist",
  keepOwnTeam: "At least one of your own teams must stay assigned to the action",
  removeForeignTeam: "Only the creator of the action or an admin can remove teams you are not a member of",
  districtInUse: "A district that is missing in the list still has teams, actions or statistics",
  chapterNotFound: "Chapter not found",
  chapterClosed: "The chapter is archived",
  chapterIncomplete: "The chapter can't go live yet, something is missing",
  chapterHasActions: "The chapter still has upcoming actions",
  chapterStatus: "Not possible in the current status of the chapter",
  cannotArchiveOwnChapter: "The chapter whose address you are using can't be archived",
  hostnameTaken: "Another chapter has this address",
  mapSearchFailed: "The map search does not answer",
  noFile: "No file uploaded",
  fileTooLarge: "File too large (at most 5 MB)",
  notXlsx: "Only .xlsx files can be imported",
  invalidXlsx: "The file is not a valid .xlsx file",
  tooManyRows: "Too many rows",
  noValidRows: "No valid rows",
  importFailed: "The file could not be processed",
} as const;

export type ApiErrorCode = keyof typeof API_ERRORS;

/** What is wrong with a field */
export const VALIDATION_RULES = {
  required: "is required",
  missing: "is missing",
  tooShort: "must be at least {limit} characters",
  tooLong: "must be at most {limit} characters",
  tooMany: "must have at most {limit} entries",
  lineBreaks: "must not contain line breaks",
  invalidCharacters: "contains invalid characters",
  invalidEmail: "must be a valid email address",
  emailTooLong: "is too long for an email address",
  dateFormat: "must have the format YYYY-MM-DD",
  timeFormat: "must have the format HH:MM",
  dateInPast: "must not be in the past",
  endBeforeStart: "must be after the start time",
  notPositive: "must be a positive whole number",
  invalidPhone: "must be a valid phone number",
  invalidSignalName: "must be a Signal username (name.123)",
  phoneOrSignal: "phone number or Signal username is required",
  passwordUnchanged: "must differ from the current password",
  invalidCategory: "is missing or not a known category",
  unknownDistrict: "is not a known district",
  unknownTeam: "names an unknown team",
  invalidUrl: "must be a web address starting with http:// or https://",
  invalidEmbedDomain: "must be a domain like https://www.example.org, without a path",
  monthFormat: "must have the format YYYY-MM",
  emailOrContactUrl: "is required without a contact form",
  invalidHostname: "must be a domain like actions.example.org, without https:// and without a path",
  duplicateEntry: "is in the list twice",
  placeNotFound: "is not a place the map search knows",
  duplicate: "an action with this title, date and start time already exists",
  invalid: "is invalid",
} as const;

export type ValidationRule = keyof typeof VALIDATION_RULES;

/**
 * A validation rule as the message of a Zod check: the route turns the
 * message back into the rule (see toIssues in src/lib/api-response.ts).
 */
export function rule<R extends ValidationRule>(name: R): R {
  return name;
}

export function isValidationRule(value: unknown): value is ValidationRule {
  return typeof value === "string" && Object.hasOwn(VALIDATION_RULES, value);
}

export interface ValidationIssue {
  /** Path of the field in the request body, e.g. "contactName" */
  field: string;
  rule: ValidationRule;
  /** The number in the rule: least or most characters, entries */
  limit?: number;
  /** The rejected value, where the message names it (Excel import) */
  value?: string;
  /** For unknownDistrict: the districts the value may name */
  districts?: { number: number; name: string }[];
}

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode;
  issues?: ValidationIssue[];
  /** The number in the message, e.g. the most rows of an import */
  limit?: number;
}

/** English message of an issue, e.g. "title: must be at least 3 characters" */
export function issueMessage(issue: ValidationIssue): string {
  const text = VALIDATION_RULES[issue.rule].replace("{limit}", String(issue.limit ?? ""));
  return `${issue.field}: ${text}`;
}
