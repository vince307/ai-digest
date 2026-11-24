# Image of the engine and the portal: by default each `docker run` executes one engine command against a mounted root; the portal is the second entrypoint (`node server.js` in /app/portal, F-01).
# Node version must match .nvmrc; change both together.
FROM node:22.22.3-bookworm-slim AS deps
# Must equal package.json "packageManager".
ARG PNPM_VERSION=12.18.0
RUN npm i -g pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

# Portal build (F-01): a full install plus `next build`; only its standalone output reaches the runtime stage.
# Node version must match .nvmrc; change both together.
FROM node:22.22.3-bookworm-slim AS portal-build
# Must equal package.json "packageManager".
ARG PNPM_VERSION=12.18.0
RUN npm i -g pnpm@${PNPM_VERSION}
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json next.config.ts components.json ./
COPY public ./public
# The whole of src/: a file-convention entry left out (instrumentation-client.ts once was) drops its feature from the
# bundle without failing the build; scripts/dockerfile-copies.test.ts keeps this line honest.
COPY src ./src
# The manual-run grammar shared with the wrapper (src/core/manual and the dashboard import it) and the E2E pickup
# that src/core/manual tests import; next build type-checks every .ts it includes (S-08).
COPY deploy/manual-fixtures.ts ./deploy/manual-fixtures.ts
# The engine-line seam fixtures (wrapper EREs) that src/core/run-send and run-summarise tests import (engine-store-faults).
COPY deploy/engine-line-fixtures.ts ./deploy/engine-line-fixtures.ts
COPY tests/e2e/support/manual-pickup.ts ./tests/e2e/support/manual-pickup.ts
# Release identity (portal-error-alarms): next build inlines NEXT_PUBLIC_* into the client bundle. Empty when the image
# is built without the arg (the portal then logs build=none). Kept right before the build so the install layer caches.
ARG AI_DIGEST_BUILD_SHA=""
ENV NEXT_PUBLIC_AI_DIGEST_BUILD=$AI_DIGEST_BUILD_SHA
RUN pnpm exec next build

# Node version must match .nvmrc; change both together.
FROM node:22.22.3-bookworm-slim AS runtime
LABEL org.opencontainers.image.source=https://github.com/vince307/ai-digest
ARG YTDLP_VERSION=2026.10.26
# sha256 copied from the SHA2-256SUMS file of the yt-dlp release above (line yt-dlp_linux).
ADD --checksum=sha256:767ba9dce7052aa196f8b12652f433d76de128ba168966fa84b6394d5e6c6795 --chmod=0755 \
    https://github.com/yt-dlp/yt-dlp/releases/download/${YTDLP_VERSION}/yt-dlp_linux /usr/local/bin/yt-dlp
COPY docker/yt-dlp.conf /etc/yt-dlp.conf
# The only Claude binary is the one bundled with @anthropic-ai/claude-agent-sdk (installed by the deps stage).
# ANTHROPIC_API_KEY is never set here: the unattended run authenticates with CLAUDE_CODE_OAUTH_TOKEN.
ENV NODE_ENV=production \
    DISABLE_UPDATES=1 \
    AI_DIGEST_ROOT=/srv/ai-digest
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src/core ./src/core
# Client-safe pure modules the engine imports too (e.g. src/core/portal/log.ts -> src/lib/client-error.ts, reached by
# every CLI command through src/core/db/read-only.ts); without them tsx fails with MODULE_NOT_FOUND.
COPY src/lib ./src/lib
# The portal (second entrypoint, F-01): Next standalone output, run with `--entrypoint node -w /app/portal ... server.js`.
# Owned by root and world-readable; the cache directory is a tmpfs at run time.
COPY --from=portal-build /app/.next/standalone /app/portal
COPY --from=portal-build /app/.next/static /app/portal/.next/static
COPY --from=portal-build /app/public /app/portal/public
RUN install -d -o node -g node /srv/ai-digest
# The server half of the release identity (the portal start line and the error lines read it); after the last COPY so
# a new sha does not invalidate the layers above. Empty without the build arg.
ARG AI_DIGEST_BUILD_SHA=""
ENV AI_DIGEST_BUILD_SHA=$AI_DIGEST_BUILD_SHA
USER node
ENTRYPOINT ["/app/node_modules/.bin/tsx", "src/core/cli.ts"]
