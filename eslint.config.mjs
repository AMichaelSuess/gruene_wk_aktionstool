import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // `_`-prefixed names mark intentionally discarded values,
      // e.g. `const { password: _, ...user } = result`.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
      // The barrels load every function and all ~100 locales (~1.7 s per
      // test file under Vitest), which timed out tests on a busy machine
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "date-fns", message: 'Import each function from its subpath, e.g. "date-fns/format".' },
            { name: "date-fns/locale", message: 'Import the locale from its subpath: "date-fns/locale/de".' },
          ],
        },
      ],
    },
  },
  {
    // No `any` may flow unchecked into typed code, e.g. a parsed request body
    // or an untyped response. Tests follow once their mocks are typed.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["src/__tests__/**"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
    },
  },
  {
    // `res.json()` is `any` and the lint rules above miss it in `.then(setX)`
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='json'][arguments.length=0]",
          message: "Read responses with readJson<…>() and a type from src/lib/api.ts.",
        },
      ],
    },
  },
  {
    // Loosely typed mocks (`req as any`, `Function`) are fine in tests.
    files: ["src/__tests__/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-function-type": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**",
    "playwright-report/**",
    "test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
