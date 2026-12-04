import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // The portal imports src/core, which reads its SQL migrations by path at run time: name every track and the prompts so the
  // standalone trace carries them without tracing the whole project.
  outputFileTracingIncludes: {
    "/*": ["src/core/db/migrations/*.sql", "src/core/db/portal-migrations/*.sql", "src/core/db/runs-migrations/*.sql", "src/core/db/chat-migrations/*.sql", "src/core/db/share-migrations/*.sql", "src/core/db/settings-migrations/*.sql", "src/core/db/usage-migrations/*.sql", "src/core/db/plan-migrations/*.sql", "src/core/db/guests-migrations/*.sql", "src/core/db/newsletter-migrations/*.sql", "src/core/db/editions-migrations/*.sql", "src/core/db/demo-migrations/*.sql", "src/core/prompts/chat.md", "src/core/prompts/share.md", "src/core/prompts/summarise.md", "src/core/prompts/summarise-post.md"],
  },
  // Item chat: the Agent SDK spawns its bundled CLI by path and must stay a plain require, not a bundled chunk.
  serverExternalPackages: ["@anthropic-ai/claude-agent-sdk"],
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
