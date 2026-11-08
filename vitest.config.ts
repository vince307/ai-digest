import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/core/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"],
    // Script tests spawn bash with stubs; CoiledSpring saw 5 s flake under load.
    testTimeout: 30_000,
  },
});
