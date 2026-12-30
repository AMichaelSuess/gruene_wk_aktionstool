/**
 * Golden master of the validation messages: for every case in
 * validation-cases.ts, the texts a person sees, stored in
 * src/__tests__/golden/validation/messages.json (German) and messages.en.json.
 *
 * After an intended change: `npx vitest run src/__tests__/golden -u`, then
 * review the diff.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { LOCALES, type Locale } from "@/i18n/locales";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "./pinned-env";
import { IMPORT_ROW_ISSUES, VALIDATION_CASES, type SchemaName } from "./validation-cases";

type Validators = typeof import("@/lib/validators");
type ErrorText = typeof import("@/lib/error-text");
type I18n = typeof import("@/i18n/messages");
type ApiResponse = typeof import("@/lib/api-response");
let validators: Validators;
let errorText: ErrorText;
let i18n: I18n;
let apiResponse: ApiResponse;

beforeAll(async () => {
  [validators, errorText, i18n, apiResponse] = await importPinned(() =>
    Promise.all([import("@/lib/validators"), import("@/lib/error-text"), import("@/i18n/messages"), import("@/lib/api-response")])
  );
}, IMPORT_TIMEOUT);

/** How the page that sends the schema names its fields */
function optionsFor(name: SchemaName, locale: Locale): import("@/lib/error-text").IssueTextOptions {
  if (name === "team") return { labels: { name: i18n.translator(locale)("fields.teamName") } };
  if (name === "districts") return { labels: { districts: i18n.translator(locale)("manage.chapter.labels.districts") } };
  if (name === "excelRow") return { context: "excel" };
  return {};
}

afterAll(unpinEnv);

function schemaFor(name: SchemaName): ZodType {
  switch (name) {
    case "action": return validators.actionSchema;
    case "actionUpdate": return validators.actionUpdateSchema("2020-01-01");
    case "signup": return validators.signupSchema;
    case "user": return validators.userSchema;
    case "userUpdate": return validators.userUpdateSchema;
    case "account": return validators.accountSchema;
    case "mySignup": return validators.mySignupSchema;
    case "newAccount": return validators.newAccountSchema;
    case "passwordLink": return validators.passwordLinkSchema;
    case "passwordChange": return validators.passwordChangeSchema;
    case "team": return validators.teamSchema;
    case "excelRow": return validators.excelRowSchema;
    case "bulkCategory": return validators.bulkCategorySchema;
    case "districts": return validators.districtsSchema;
  }
}

describe.each(LOCALES)("validation messages golden master: %s", (locale) => {
  const file = (name: string) => `./validation/${name}${locale === "de" ? "" : `.${locale}`}.json`;
  const issueText: ReturnType<ErrorText["errorTexts"]>["issueText"] = (issue, options) =>
    errorText.errorTexts(i18n.translator(locale), BERLIN_MITTE).issueText(issue, options);

  it("shows the same text for every invalid input", async () => {
    const messages: Record<string, string[]> = {};
    for (const c of VALIDATION_CASES) {
      const result = schemaFor(c.schema).safeParse(c.input);
      messages[c.name] = result.success
        ? []
        : apiResponse.toIssues(result.error).map((issue) => issueText(issue, optionsFor(c.schema, locale)));
    }
    await expect(JSON.stringify(messages, null, 2) + "\n").toMatchFileSnapshot(file("messages"));
  });

  it("shows the same text for the errors the import route adds to a row", async () => {
    const messages = IMPORT_ROW_ISSUES.map((issue) => issueText(issue, { context: "excel" }));
    await expect(JSON.stringify(messages, null, 2) + "\n").toMatchFileSnapshot(file("import-row-messages"));
  });
});
