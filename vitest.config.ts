import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // `src/app` code imports through `@/` (tsconfig paths); Vitest needs the same alias.
  resolve: { alias: { "@": resolve(process.cwd(), "src") } },
  test: {
    environment: "node",
    include: ["src/core/**/*.test.ts", "src/app/**/*.test.ts", "src/lib/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"],
    // Script tests spawn bash with stubs; CoiledSpring saw 5 s flake under load.
    testTimeout: 30_000,
  },
});
