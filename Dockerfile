# One-shot CLI image of the engine: each `docker run` executes one engine command against a mounted root.
# Node version must match .nvmrc; change both together.
FROM node:22.22.3-bookworm-slim AS deps
# Must equal package.json "packageManager".
ARG PNPM_VERSION=12.18.0
RUN npm i -g pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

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
RUN install -d -o node -g node /srv/ai-digest
USER node
ENTRYPOINT ["/app/node_modules/.bin/tsx", "src/core/cli.ts"]
