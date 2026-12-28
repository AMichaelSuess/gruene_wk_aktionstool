/**
 * Golden master of the validation messages: for every case in
 * validation-cases.ts, the texts a person sees, stored in
 * src/__tests__/golden/validation/messages.json.
 *
 * After an intended change: `npx vitest run src/__tests__/golden -u`, then
 * review the diff.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import { BERLIN_MITTE } from "../chapter-fixtures";
import { IMPORT_TIMEOUT, importPinned, unpinEnv } from "./pinned-env";
import { IMPORT_ROW_ISSUES, VALIDATION_CASES, type SchemaName } from "./validation-cases";

type Validators = typeof import("@/lib/validators");
type ErrorText = typeof import("@/lib/error-text");
type ApiResponse = typeof import("@/lib/api-response");
let validators: Validators;
let errorText: ErrorText;
let apiResponse: ApiResponse;

beforeAll(async () => {
  [validators, errorText, apiResponse] = await importPinned(() =>
    Promise.all([import("@/lib/validators"), import("@/lib/error-text"), import("@/lib/api-response")])
  );
}, IMPORT_TIMEOUT);

/** How the page that sends the schema names its fields */
function optionsFor(name: SchemaName): import("@/lib/error-text").IssueTextOptions {
  if (name === "team") return { labels: errorText.TEAM_LABELS };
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
    case "districtUpdate": return validators.districtUpdateSchema;
  }
}

describe("validation messages golden master", () => {
  it("shows the same text for every invalid input", async () => {
    const messages: Record<string, string[]> = {};
    for (const c of VALIDATION_CASES) {
      const result = schemaFor(c.schema).safeParse(c.input);
      messages[c.name] = result.success
        ? []
        : apiResponse.toIssues(result.error).map((issue) => errorText.errorTexts(BERLIN_MITTE).issueText(issue, optionsFor(c.schema)));
    }
    await expect(JSON.stringify(messages, null, 2) + "\n").toMatchFileSnapshot("./validation/messages.json");
  });

  it("shows the same text for the errors the import route adds to a row", async () => {
    const messages = IMPORT_ROW_ISSUES.map((issue) => errorText.errorTexts(BERLIN_MITTE).issueText(issue, { context: "excel" }));
    await expect(JSON.stringify(messages, null, 2) + "\n").toMatchFileSnapshot("./validation/import-row-messages.json");
  });
});
