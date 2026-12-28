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
      "no-restricted-imports": ["error", { paths: [...DATE_FNS_BARRELS, ...NAVIGATION_WITHOUT_LANGUAGE] }],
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
        {
          selector: "JSXOpeningElement[name.name='a'] > JSXAttribute[name.name='href'] > Literal[value=/^\\u002F(?!api\\u002F)/]",
          message: "Use Link from @/i18n/navigation, which stays in the language of the page.",
        },
      ],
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
