import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // The portal imports src/core, which reads its SQL migrations by path at run time: name both tracks so the
  // standalone trace carries them without tracing the whole project.
  outputFileTracingIncludes: {
    "/*": ["src/core/db/migrations/*.sql", "src/core/db/portal-migrations/*.sql"],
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
