import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // The portal imports src/core, which reads its SQL migrations by path at run time: name the three tracks so the
  // standalone trace carries them without tracing the whole project.
  outputFileTracingIncludes: {
    "/*": ["src/core/db/migrations/*.sql", "src/core/db/portal-migrations/*.sql", "src/core/db/runs-migrations/*.sql", "src/core/db/chat-migrations/*.sql", "src/core/prompts/chat.md"],
  },
  images: { unoptimized: true },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
