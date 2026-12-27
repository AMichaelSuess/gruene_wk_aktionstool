# Multi-stage build for the action coordination app (Next.js + Prisma)
# Node.js 24 LTS on Alpine (Prisma needs OpenSSL)

# Series tag without a digest: every build pulls the newest Node 24 image, so
# Node patch releases arrive with the next deployment. The series (Node 24 LTS,
# the Alpine release inside) is checked monthly by .github/scripts/check-eol.mjs,
# see docs/deployment/image-maintenance.md.
FROM node:24-alpine AS base
# Apply OS security fixes released since Docker Hub last rebuilt the base
# image, so a redeploy clears scanner findings that already have a fix. The
# layer is cached: use a deploy without build cache to pick up new fixes.
# openssl: Prisma engines. No curl: the health check and the scheduled tasks
# of Coolify use the wget of BusyBox, which is part of Alpine.
RUN apk upgrade --no-cache && apk add --no-cache openssl ca-certificates
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ── Stage 1: Build ──────────────────────────────────────────────────
FROM base AS builder

# Values baked in at build time. Coolify passes them as build arguments
# when they are marked as "Build Variable" there.
# After a change a redeploy (rebuild) is needed, not a restart.
ARG NEXT_PUBLIC_ORG_SHORT_NAME
ARG NEXT_PUBLIC_ORG_FULL_NAME
ARG NEXT_PUBLIC_MAP_CENTER
ARG NEXT_PUBLIC_MAP_ZOOM
# Tile server of the map; next.config.ts adds its host to the CSP
ARG NEXT_PUBLIC_MAP_TILE_URL
ARG NEXT_PUBLIC_MAP_ATTRIBUTION
ARG NEXT_PUBLIC_DISTRICT_LABEL
ARG NEXT_PUBLIC_DISTRICT_LABEL_PLURAL
ARG NEXT_PUBLIC_DISTRICT_LABEL_SHORT
ARG NEXT_PUBLIC_DISTRICT_NUMBERS
# Former names of the four above, still read until every instance has switched
ARG NEXT_PUBLIC_WAHLKREIS_LABEL
ARG NEXT_PUBLIC_WAHLKREIS_LABEL_PLURAL
ARG NEXT_PUBLIC_WAHLKREIS_LABEL_SHORT
ARG NEXT_PUBLIC_WAHLKREIS_NUMMERN
# Visual theme: "brutalist" (default) or "emerald"
ARG NEXT_PUBLIC_THEME
# Texts in the campaign hero of the start page (theme "emerald" only)
ARG NEXT_PUBLIC_HERO_TITLE
ARG NEXT_PUBLIC_HERO_TEXT
# Taken over by next.config.ts into the header rules (CSP frame-ancestors)
ARG ALLOWED_EMBED_DOMAIN

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .

# If a test fails, the build aborts and the running deployment stays
RUN npm test
RUN npm run build && rm -rf .next/cache

# Bundle the scripts for initial setup and emergency login into JS files so
# they run in the runtime image without tsx (devDependency). Everything but the Prisma client goes into the
# bundle: the standalone node_modules only has what the server loads, and the
# server bundles bcryptjs instead of loading it.
RUN npx esbuild prisma/bootstrap.ts prisma/login-link.ts --bundle --platform=node --format=cjs \
    --external:@prisma/client --outdir=dist

# The Prisma CLI for "migrate deploy" at startup, with exactly the packages it
# needs from the lockfile (overrides included). TypeScript is only an optional
# peer of Prisma, for a prisma.config.ts this project does not have.
RUN npm query '#prisma, #prisma *' > /tmp/prisma-cli.json \
  && node -e 'const fs = require("fs"); \
    for (const { location } of JSON.parse(fs.readFileSync("/tmp/prisma-cli.json"))) \
      if (!/(^|\/)typescript$/.test(location)) \
        fs.cpSync(location, "/prisma-cli/" + location, { recursive: true });'

# ── Stage 2: Runtime ────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
# server.js listens on HOSTNAME, which Docker sets to the container ID. "::"
# listens on IPv4 and IPv6 like next start: BusyBox wget (health check,
# scheduled tasks) tries localhost as ::1 first and does not fall back to IPv4.
ENV HOSTNAME=::
# Deliberately leave the time zone at UTC (Node default): action dates are
# stored as UTC midnight in the DB, several routes compute with local time.

# Remove npm, npx, corepack and Yarn: nothing needs them at runtime, and
# their bundled packages (tar, glob, minimatch, undici …) would otherwise
# show up as vulnerabilities in the image scan.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

# Standalone output (output: "standalone" in next.config.ts): server.js, the
# built server and only the files of node_modules it loads. next.config.ts
# is already applied in it and not needed at runtime.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /prisma-cli/node_modules /opt/prisma-cli/node_modules
COPY --from=builder /app/dist ./dist
# Only the runtime cache must be writable, everything else stays read-only
RUN mkdir -p .next/cache && chown node:node .next/cache

USER node

EXPOSE 3000

# No HEALTHCHECK: the health check is configured in Coolify (/api/health).

# Run migrations before starting; if one fails, the app does not start
CMD ["sh", "-c", "node /opt/prisma-cli/node_modules/prisma/build/index.js migrate deploy && exec node server.js"]
