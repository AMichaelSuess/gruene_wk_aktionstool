# Multi-Stage-Build für die Aktionskoordination (Next.js + Prisma)
# Node.js 24 LTS auf Alpine (Prisma benötigt OpenSSL)

# Series tag without a digest: every build pulls the newest Node 24 image, so
# Node patch releases arrive with the next deployment. The series (Node 24 LTS,
# the Alpine release inside) is checked monthly by .github/scripts/check-eol.mjs,
# see docs/deployment/image-maintenance.md.
FROM node:24-alpine AS base
# Apply OS security fixes released since Docker Hub last rebuilt the base
# image, so a redeploy clears scanner findings that already have a fix. The
# layer is cached: use a deploy without build cache to pick up new fixes.
# openssl: Prisma-Engines; curl: Health-Check und Scheduled Tasks von Coolify
RUN apk upgrade --no-cache && apk add --no-cache openssl ca-certificates curl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ── Stage 1: Build ──────────────────────────────────────────────────
FROM base AS builder

# Werte, die beim Build fest eingebaut werden. Coolify übergibt sie als
# Build-Argumente, wenn sie dort als "Build Variable" markiert sind.
# Nach einer Änderung ist ein Redeploy (Neubau) nötig, kein Restart.
ARG NEXT_PUBLIC_ORG_SHORT_NAME
ARG NEXT_PUBLIC_ORG_FULL_NAME
ARG NEXT_PUBLIC_MAP_CENTER
ARG NEXT_PUBLIC_MAP_ZOOM
# Kachelserver der Karte; next.config.ts übernimmt den Host in die CSP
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
# Visuelles Theme: "brutalist" (Default) oder "emerald"
ARG NEXT_PUBLIC_THEME
# Texte im Kampagnen-Kopfbereich der Startseite (nur Theme "emerald")
ARG NEXT_PUBLIC_HERO_TITLE
ARG NEXT_PUBLIC_HERO_TEXT
# Wird von next.config.ts in die Header-Regeln (CSP frame-ancestors) übernommen
ARG ALLOWED_EMBED_DOMAIN

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .

# Schlägt ein Test fehl, bricht der Build ab und das laufende Deployment bleibt
RUN npm test
RUN npm run build && rm -rf .next/cache

# Bootstrap-Script zu einer JS-Datei bündeln, damit es im Laufzeit-Image
# ohne tsx (devDependency) läuft
RUN npx esbuild prisma/bootstrap.ts --bundle --platform=node --format=cjs \
    --packages=external --outfile=dist/bootstrap.js

# ── Stage 2: Laufzeit ───────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
# Zeitzone bewusst UTC lassen (Node-Default): Aktionsdaten liegen als
# UTC-Mitternacht in der DB, mehrere Routen rechnen mit lokaler Zeit.

COPY package.json package-lock.json ./
COPY prisma ./prisma
# postinstall führt "prisma generate" aus (prisma ist eine Dependency).
# Danach npm, npx, corepack und Yarn entfernen: Zur Laufzeit braucht sie
# niemand, und ihre mitgelieferten Pakete (tar, glob, minimatch, undici …)
# tauchen sonst im Image-Scan als Schwachstellen auf.
RUN npm ci --omit=dev && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
    /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-* /root/.npm

COPY --from=builder /app/next.config.ts ./
# next start lädt next.config.ts zur Laufzeit neu, samt der Module, die es importiert
COPY --from=builder /app/src/lib/map-config.ts ./src/lib/map-config.ts
COPY --from=builder /app/public ./public
# .next muss für den Laufzeit-Cache schreibbar sein, alles andere nur lesbar
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder /app/dist ./dist

USER node

EXPOSE 3000

# Kein HEALTHCHECK: Der Health-Check wird in Coolify konfiguriert (/api/health).

# Migrationen vor dem Start ausführen; schlägt eine fehl, startet die App nicht
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node_modules/.bin/next start"]
