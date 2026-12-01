import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Designer deliverables, local only and read-only (git-excluded on the maintainer's Mac).
    "designs/**",
    // Local test output (gitignored): a failed Playwright run leaves generated JS here.
    "playwright-report/**",
    "test-results/**",
    "playwright/.auth/**",
  ]),
]);

export default eslintConfig;
