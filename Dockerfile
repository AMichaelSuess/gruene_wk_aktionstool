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

# Bundle the bootstrap script into a JS file so it runs in the runtime image
# without tsx (devDependency)
RUN npx esbuild prisma/bootstrap.ts --bundle --platform=node --format=cjs \
    --packages=external --outfile=dist/bootstrap.js

# ── Stage 2: Runtime ────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
# Deliberately leave the time zone at UTC (Node default): action dates are
# stored as UTC midnight in the DB, several routes compute with local time.

COPY package.json package-lock.json ./
COPY prisma ./prisma
# postinstall runs "prisma generate" (prisma is a dependency).
# Then remove npm, npx, corepack and Yarn: nothing needs them at runtime,
# and their bundled packages (tar, glob, minimatch, undici …) would
# otherwise show up as vulnerabilities in the image scan.
RUN npm ci --omit=dev && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* /root/.npm

COPY --from=builder /app/next.config.ts ./
# next start reloads next.config.ts at runtime, along with the modules it imports
COPY --from=builder /app/src/lib/map-config.ts ./src/lib/map-config.ts
COPY --from=builder /app/public ./public
# .next must be writable for the runtime cache, everything else read-only
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder /app/dist ./dist

USER node

EXPOSE 3000

# No HEALTHCHECK: the health check is configured in Coolify (/api/health).

# Run migrations before starting; if one fails, the app does not start
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node_modules/.bin/next start"]
