/**
 * What a page shows when a request fails: the texts in messages/*.json for the
 * errors the API sends (src/lib/api-errors.ts). Every code and every
 * validation rule is part of a message key here, so a new one without a text
 * is a compile error.
 */
import type { Messages, Translate } from "@/i18n/messages";
import type { ApiErrorBody, ValidationIssue } from "@/lib/api-errors";
import type { DistrictStyle } from "@/lib/chapter";
import { labels } from "@/lib/labels";

/** Name of each field in a message, by its key in the request body; districts are named by the chapter */
const FIELD_NAMES: Record<string, keyof Messages["fields"]> = {
  title: "title",
  description: "description",
  date: "date",
  startTime: "startTime",
  endTime: "endTime",
  address: "address",
  category: "category",
  contactName: "contactName",
  contactEmail: "contactEmail",
  contactPhone: "phone",
  maxParticipants: "maxParticipants",
  teamIds: "teams",
  teams: "teams",
  actionIds: "actions",
  ids: "actions",
  firstName: "firstName",
  lastName: "lastName",
  email: "email",
  phone: "phone",
  signalName: "signalName",
  name: "name",
  password: "password",
  newPassword: "password",
  consent: "consent",
  currentPassword: "currentPassword",
  role: "role",
  number: "number",
  id: "id",
};

/** Wording for one field and rule that differs from the general one */
const SPECIAL_TEXTS: Record<string, keyof Messages["validation"]["special"]> = {
  "password.required": "password",
  "currentPassword.required": "currentPassword",
  "districtId.required": "district",
  "category.required": "category",
  "consent.required": "consent",
  "privacy.required": "privacy",
  "actionIds.required": "actions",
  "ids.required": "actions",
  "actionIds.tooMany": "tooManyActions",
  "ids.tooMany": "tooManyActions",
};

/** In the preview of an Excel import, named after the columns of the template */
const IMPORT_TEXTS: Record<string, keyof Messages["validation"]["import"]> = {
  "contactName.missing": "contactName",
  "contactEmail.invalidEmail": "contactEmail",
  "contactPhone.missing": "contactPhone",
};

export interface IssueTextOptions {
  /** "excel" for the rows of an import preview */
  context?: "excel";
  /** Field names for this page, e.g. { name: "Teamname" } */
  labels?: Record<string, string>;
}

/** The texts with the words of the chapter. Components get them from useErrorText(). */
export function errorTexts(t: Translate, chapter: DistrictStyle) {
  const { districtType } = chapter;
  const { districtWords, formatDistrict, categoryOptions } = labels(t, chapter);

  function fieldLabel(field: string): string {
    if (field === "districtId" || field === "district") return districtWords.singular;
    return Object.hasOwn(FIELD_NAMES, field) ? t(`fields.${FIELD_NAMES[field]}`) : field;
  }

  /** What is wrong with a field, as a sentence for the person who filled it in */
  function issueText(issue: ValidationIssue, options: IssueTextOptions = {}): string {
    const field = issue.field.split(".")[0];
    const key = `${field}.${issue.rule}`;
    const limit = issue.limit ?? "";
    if (options.context === "excel" && Object.hasOwn(IMPORT_TEXTS, key)) return t(`validation.import.${IMPORT_TEXTS[key]}`);
    if (Object.hasOwn(SPECIAL_TEXTS, key)) return t(`validation.special.${SPECIAL_TEXTS[key]}`, { limit, districtType });
    if (issue.rule === "unknownDistrict" && issue.value === undefined) {
      return t("validation.special.districtMissing", { districtType });
    }
    return t(`validation.rules.${issue.rule}`, {
      label: options.labels?.[field] ?? fieldLabel(field),
      limit,
      value: issue.value ?? "",
      districtType,
      districts: [...(issue.districts ?? []).map(formatDistrict), districtWords.all].join(", "),
      categories: categoryOptions.map(({ label }) => label).join(", "),
    });
  }

  /**
   * Text for a failed request: the first rejected field of a validation
   * error, the text for the error code, or `fallback` when the body has neither.
   */
  function apiErrorText(
    body: Partial<ApiErrorBody> | null | undefined,
    fallback: string,
    options?: IssueTextOptions
  ): string {
    if (!body?.code) return fallback;
    const firstIssue = body.issues?.[0];
    if (body.code === "validation" && firstIssue) return issueText(firstIssue, options);
    // An older page may get a code it doesn't know yet
    if (!t.has(`errors.${body.code}`)) return fallback;
    return t(`errors.${body.code}`, { limit: body.limit ?? "", districtType });
  }

  return { issueText, apiErrorText };
}

/** The part of an input, select or textarea that says what the browser finds wrong with it */
export interface CheckedField {
  type: string;
  validity: Partial<ValidityState>;
  minLength?: number;
  maxLength?: number;
  min?: string;
  max?: string;
}

/** What the browser finds wrong with a field, instead of the message in its own language */
export function fieldErrorText(t: Translate, field: CheckedField, requiredText?: string): string {
  const { type, validity } = field;
  // A half-typed date or number counts as empty too, so this comes first
  if (validity.badInput && (type === "number" || type === "date" || type === "time")) {
    return t(`validation.browser.${type}`);
  }
  if (validity.valueMissing) {
    if (requiredText) return requiredText;
    if (type === "checkbox") return t("validation.browser.checkbox");
    return type === "select-one" ? t("validation.browser.select") : t("validation.browser.empty");
  }
  if (validity.typeMismatch && type === "email") return t("validation.browser.email");
  if (validity.tooShort) return t("validation.browser.tooShort", { limit: field.minLength ?? "" });
  if (validity.tooLong) return t("validation.browser.tooLong", { limit: field.maxLength ?? "" });
  if (validity.rangeUnderflow) return t("validation.browser.tooSmall", { limit: field.min ?? "" });
  if (validity.rangeOverflow) return t("validation.browser.tooLarge", { limit: field.max ?? "" });
  if (validity.stepMismatch && type === "number") return t("validation.browser.wholeNumber");
  return t("validation.browser.other");
}
