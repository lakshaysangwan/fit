// @ts-check
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "android", "dev-dist", ".wrangler", "node_modules", "worker/worker-configuration.d.ts", "playwright-report", "test-results"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-restricted-syntax": ["error", { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Render text, never HTML." }],
    },
  },
  // Adding our own colours and text styles to MUI's types means extending its interfaces; a type alias cannot do that.
  { files: ["src/theme.ts"], rules: { "@typescript-eslint/no-empty-object-type": ["error", { allowInterfaces: "with-single-extends" }] } },
  // Playwright reads fixture names from this pattern, so it has to be written even when a fixture uses none.
  { files: ["e2e/**/*.ts"], rules: { "no-empty-pattern": "off" } },
  // vite.android.config.ts puts other files in the place of these two, and knows them only by this name.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns: [{ regex: "^\\.{1,2}/(.*/)?(native|update)$", allowTypeImports: true, message: "Write @/lib/native or @/lib/update, or the Android app gets the website's one." }] }] },
  },
  { files: ["src/**/*.{ts,tsx}"], languageOptions: { globals: globals.browser }, extends: [reactHooks.configs.flat.recommended] },
);
