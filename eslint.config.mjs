import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const DATE_FNS_BARRELS = [
  { name: "date-fns", message: 'Import each function from its subpath, e.g. "date-fns/format".' },
  { name: "date-fns/locale", message: 'Import the locale from its subpath: "date-fns/locale/de".' },
];

// They know nothing about the language in the URL
const NAVIGATION_WITHOUT_LANGUAGE = [
  { name: "next/link", message: "Use Link from @/i18n/navigation, which stays in the language of the page." },
  {
    name: "next/navigation",
    importNames: ["redirect", "permanentRedirect", "usePathname", "useRouter"],
    message: "Import it from @/i18n/navigation, which stays in the language of the page.",
  },
  { name: "next-auth/react", importNames: ["signOut"], message: "Use useLogOut(), which stays in the language of the page." },
];

// The client in src/lib/db.ts sees the rows of every chapter
const UNSCOPED_DATABASE = {
  regex: "(^|/)lib/(db|prisma-client)$|^\\.{1,2}/(db|prisma-client)$",
  message: "Use currentDb() or chapterDb() from @/lib/chapter-db, which only see one chapter. Exceptions are listed in eslint.config.mjs.",
};

// What belongs to no chapter: accounts, logins, settings and jobs across chapters.
// Before adding a file, check that none of its queries reads or changes rows with a chapterId without naming the chapter
const MAY_USE_UNSCOPED_DATABASE = [
  "src/__tests__/**",
  "src/instrumentation-node.ts",
  // The clients themselves
  "src/lib/{db,chapter-db}.ts",
  // Settings
  "src/lib/chapter-settings.ts",
  "src/lib/{chapter-form,platform-chapters,delete-chapter}.ts",
  "src/app/api/health/route.ts",
  // Logins and links
  "src/lib/{auth,credentials,login-link,password-link,account-link,require-role}.ts",
  "src/app/api/login-links/**",
  "src/app/api/accounts/**",
  // Accounts
  "src/lib/{account-cleanup,delete-account,first-admin,members,my-signups,platform-admins,recipient-locale}.ts",
  "src/app/api/me/{route,language/route,password/route}.ts",
  "src/app/api/users/**",
  // Expired links and inactive accounts
  "src/app/api/cron/{cleanup-accounts,cleanup-signups}/route.ts",
];

const SYNTAX_IN_PAGES = [
  {
    // `res.json()` is `any` and the lint rules for `any` miss it in `.then(setX)`
    selector: "CallExpression[callee.property.name='json'][arguments.length=0]",
    message: "Read responses with readJson<…>() and a type from src/lib/api.ts.",
  },
  {
    selector: "JSXOpeningElement[name.name='a'] > JSXAttribute[name.name='href'] > Literal[value=/^\\u002F(?!api\\u002F)/]",
    message: "Use Link from @/i18n/navigation, which stays in the language of the page.",
  },
];

// Text that people see must exist in every language. "Words" are two letters
// in a row, so arrows, "×" and "–" are fine.
const HARD_CODED = "Put the text into messages/de.json and messages/en.json and read it with useTranslations().";
const WORDS = "/\\p{L}{2}/u";
// A text by itself, or as one side of `a ? "x" : "y"`, `a && "x"`, `a ?? "x"`
const texts = (parent) =>
  ["", " > ConditionalExpression", " > LogicalExpression"].flatMap((inner) => [
    `${parent}${inner} > Literal[value=${WORDS}]`,
    `${parent}${inner} > TemplateLiteral > TemplateElement[value.raw=${WORDS}]`,
  ]);
const VISIBLE_ATTRIBUTES = "/^(aria-label|aria-description|alt|title|placeholder|label|hint|description|subtitle|confirmLabel)$/";
const HARD_CODED_TEXT = [
  `JSXText[value=${WORDS}]`,
  ...texts(":matches(JSXElement, JSXFragment) > JSXExpressionContainer"),
  ...texts(`JSXAttribute[name.name=${VISIBLE_ATTRIBUTES}]`),
  ...texts(`JSXAttribute[name.name=${VISIBLE_ATTRIBUTES}] > JSXExpressionContainer`),
  // `classNames={{ title: "text-sm" }}` names CSS classes
  ...texts(`Property[key.name=${VISIBLE_ATTRIBUTES}]:not(Property[key.name='classNames'] Property)`),
  ...texts("CallExpression[callee.name=/^set\\w*(Error|Message)$/]"),
  ...texts("CallExpression[callee.object.name='toast']"),
  // Anywhere else: German letters, or a sentence that isn't an exception for developers
  "Literal[value=/[äöüßÄÖÜ„]/]",
  "TemplateElement[value.raw=/[äöüßÄÖÜ„]/]",
  ":not(NewExpression) > Literal[value=/^\\p{Lu}\\p{Ll}* \\p{L}/u]",
].map((selector) => ({ selector, message: HARD_CODED }));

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
      "no-restricted-imports": ["error", { paths: DATE_FNS_BARRELS }],
    },
  },
  {
    // A later block replaces this rule instead of adding to it, so each one lists everything
    files: ["src/**/*.{ts,tsx}"],
    ignores: MAY_USE_UNSCOPED_DATABASE,
    rules: { "no-restricted-imports": ["error", { paths: DATE_FNS_BARRELS, patterns: [UNSCOPED_DATABASE] }] },
  },
  {
    // No `any` may flow unchecked into typed code, e.g. a parsed request body
    // or an untyped response.
    files: ["**/*.ts", "**/*.tsx"],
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
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: ["src/components/useLogOut.ts"],
    rules: {
      // Takes /api/… for pages, now that every page is below [locale]. The rule for <a> below replaces it
      "@next/next/no-html-link-for-pages": "off",
      "no-restricted-imports": ["error", { paths: [...DATE_FNS_BARRELS, ...NAVIGATION_WITHOUT_LANGUAGE], patterns: [UNSCOPED_DATABASE] }],
    },
  },
  {
    files: MAY_USE_UNSCOPED_DATABASE.filter((file) => file.startsWith("src/app/")),
    rules: { "no-restricted-imports": ["error", { paths: [...DATE_FNS_BARRELS, ...NAVIGATION_WITHOUT_LANGUAGE] }] },
  },
  {
    // src/lib/log.ts decides what gets into the log and keeps personal data out of it
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/log.ts", "src/__tests__/**"],
    rules: { "no-console": "error" },
  },
  {
    files: ["src/app/**/*.tsx", "src/components/**/*.tsx"],
    rules: { "no-restricted-syntax": ["error", ...SYNTAX_IN_PAGES, ...HARD_CODED_TEXT] },
  },
  {
    // Without JSX, but with text for pages
    files: ["src/app/\\[locale\\]/**/*.ts", "src/components/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...HARD_CODED_TEXT] },
  },
  {
    // Legal texts have one component per language, see src/__tests__/config/legal-pages.test.ts
    files: ["src/app/**/privacy/*.tsx", "src/app/**/imprint/*.tsx", "src/app/**/TranslationNote.tsx"],
    rules: { "no-restricted-syntax": ["error", ...SYNTAX_IN_PAGES] },
  },
  {
    // A tool for developers, in English only
    files: ["src/app/**/platform/showcase/*.tsx"],
    rules: { "no-restricted-syntax": ["error", ...SYNTAX_IN_PAGES] },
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
