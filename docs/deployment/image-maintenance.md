# Maintenance: container images and vulnerabilities

How the images of this app stay up to date and free of known vulnerabilities. Applies only to the
resources of **this app** in Coolify (application and database). The server, Coolify itself and the
reverse proxy are maintained at the server level and are not covered here; for Loki and Grafana see
[logs-loki-grafana.md](logs-loki-grafana.md#9-maintenance).

## Contents

1. [Which images run](#1-which-images-run)
2. [Who checks what](#2-who-checks-what)
3. [Image scan in Coolify](#3-image-scan-in-coolify)
4. [OS security updates in the Dockerfile](#4-os-security-updates-in-the-dockerfile)
5. [Monthly end-of-life check](#5-monthly-end-of-life-check)
6. [Yearly tasks](#6-yearly-tasks)
7. [Ignored findings](#7-ignored-findings)

---

## 1. Which images run

| Coolify resource | Image | Release series | Supported until |
|---|---|---|---|
| Application | `node:24-alpine` (`Dockerfile`, without digest) | Node.js 24 LTS · Alpine 3.25 | 2028-04-30 · 2028-11-01 |
| Database | `postgres:17-alpine` (set in Coolify) | PostgreSQL 17 · Alpine 3.24 | 2029-11-08 · 2028-06-01 |

As of December 2026, source: [endoflife.date](https://endoflife.date). A new Alpine version comes out every six
months (each supported for about two years); `node:24-alpine` and
`postgres:17-alpine` move to it on their own with the next rebuild on Docker Hub.

**A series tag only gets patches while its series is supported.** Docker Hub rebuilds
tags like `node:24-alpine` or `postgres:17-alpine` regularly as long as Node 24,
PostgreSQL 17 etc. are maintained. When the series ends, the tag is no longer rebuilt,
without a warning. Every deployment then ships the same frozen image, and the vulnerabilities
in it pile up unnoticed. That is why there is the end-of-life check ([section 5](#5-monthly-end-of-life-check))
and the yearly tasks ([section 6](#6-yearly-tasks)).

Never deploy `latest` or a tag without a version number; only Node.js LTS versions (even major numbers).

## 2. Who checks what

| Tool | Covers | Does not cover |
|---|---|---|
| **Coolify image scan** | known vulnerabilities (CVEs) in OS packages and bundled programs of the running image | expiring release series |
| **End-of-life check** (`.github/workflows/eol-check.yml`) | release series that are ending or have already ended | individual CVEs |
| **Dependabot** (`.github/dependabot.yml`) | CVE alerts and update PRs for npm packages from `package-lock.json` | Docker images: no CVE alerts, and its update PRs don't recognize whether a new major version is LTS (Node) or stable (nginx) |

Dependabot is therefore only set up for npm. The base image updates itself through the tag
([section 4](#4-os-security-updates-in-the-dockerfile)); the switch to a new Node major version
is done by a person ([section 6](#6-yearly-tasks)).

## 3. Image scan in Coolify

The scan has to be switched on per resource (application **and** database). After every deployment and
after every update of the database: **Scan now** and review the result.

How to assess a result:

- **OS packages (`apk`)** come from the base image. If it says "Fix available", a
  deployment without build cache fixes them ([section 4](#4-os-security-updates-in-the-dockerfile)). For the
  database, Docker Hub first has to rebuild the image (see below).
- **npm packages that are not in `package-lock.json`** belong to tools in the base image.
  npm, npx, corepack and Yarn are therefore deleted in the runtime image (see `Dockerfile`).
  If such a package shows up there anyway, it comes from another bundled tool.
- **npm packages from `package-lock.json`:** first look for a fix within the allowed version range
  (`npm update <paket>`). If the fix needs a major update of a transitive dependency,
  check whether untrusted input reaches the affected code at all. If not:
  ignore the finding in Coolify **per advisory ID** (so that new advisories for the same
  package are still reported), close the matching Dependabot alert as "Risk is tolerable" and enter the
  reason in [section 7](#7-ignored-findings).

### Database image

There is no Dockerfile of its own for the database; Coolify starts `postgres:17-alpine` directly.
OS fixes only arrive there when Docker Hub rebuilds the tag. If the scan shows findings with
"Fix available": check the "Last pushed" date on [Docker Hub](https://hub.docker.com/_/postgres/tags?name=17-alpine);
if it is newer than the running image, update the database in Coolify
(pull the image again and restart), then scan again. Make a backup first
([section 12 of the deployment guide](coolify-deployment.md#12-database-access-and-backups)).

## 4. OS security updates in the Dockerfile

The `Dockerfile` names only the series tag `node:24-alpine`, without a digest. On every build Docker fetches
the newest image for this tag (in the Coolify build log: `load metadata for
docker.io/library/node:24-alpine`). Node patch releases and new Alpine versions thus arrive with the
next deployment, without a commit. When the base image changes, Docker rebuilds all following steps,
even without "Disable build cache".

Docker Hub rebuilds the base images only every few weeks; Alpine publishes security updates
continuously. That is why the `base` stage of the `Dockerfile` runs `apk upgrade` as its first step.
So every newly built image contains all OS fixes published up to then, even if Docker Hub
hasn't caught up yet.

Docker caches this step. A normal deployment therefore does **not** pick up new fixes.
Procedure when the scan reports OS packages with "Fix available":

1. Coolify → application → **Redeploy** with the **build cache disabled** (option "Force rebuild"
   or "Disable build cache").
2. After the deployment, **Scan now** again. The findings should be gone.

The runtime image has no `npm` and no `npx`. Whoever needs Prisma in the container terminal calls
it directly: `node /opt/prisma-cli/node_modules/prisma/build/index.js migrate status`.

## 5. Monthly end-of-life check

`.github/scripts/check-eol.mjs` runs on the 1st of every month as a GitHub Action (`.github/workflows/eol-check.yml`,
can be started manually under **Actions → Base image EOL check → Run workflow**). It checks:

- every image from a `FROM` line of the Dockerfiles in the repository,
- the images from `EXTRA_IMAGES` in `.github/scripts/check-eol.mjs`, the images that Coolify starts directly
  for this app (currently the database),
- and for each of these images the operating system in it (Alpine, also Debian and Ubuntu; read from `/etc/os-release`).

It fails when a series has reached its end of life or reaches it in less than 60 days,
when a Node.js version is not LTS, when a tag doesn't name a version series (e.g.
`latest`) or when an image isn't mapped to an endoflife.date product. A red run is the
warning: GitHub sends it by email to the person who last changed the schedule.

Run locally (needs network and Docker):

```bash
npm run test:scripts          # unit tests of the check
node .github/scripts/check-eol.mjs
```

**When the check is red:**

- *End of life / ends soon:* switch to the next supported series: change the tag in the `Dockerfile`,
  build, test, deploy. For the
  database see [section 6](#6-yearly-tasks).
- *Not LTS / mainline:* go back to the current LTS or stable series.
- *No product mapped:* add the image to `PRODUCTS` or the operating system to `OS_PRODUCTS`
  (slug as in the URL on endoflife.date).
- *Network error:* repeat the run via **Re-run jobs**.

**Keep `EXTRA_IMAGES` up to date:** If the image of the database changes in Coolify or another
resource is added that starts a ready-made image, adjust the list in `.github/scripts/check-eol.mjs` and the
table in [section 1](#1-which-images-run). Only add resources of this app,
no shared server infrastructure.

## 6. Yearly tasks

| When | Task |
|---|---|
| every year in October/November | A new Node.js LTS version comes out (even major number). Switch within a year: adjust `FROM` in the `Dockerfile` and `.nvmrc`, test locally and with `npm run e2e`. **Node 24 ends on 2028-04-30**: switch to Node 26 in fall 2027 at the latest. |
| May and November | A new Alpine version comes out. `node:24-alpine` and `postgres:17-alpine` switch on their own with the next rebuild on Docker Hub; the application picks this up with the next deployment without a commit. The Docker build runs the tests but doesn't start the app. So after the deployment check: `/api/health` (Prisma and database), home page with logo (image optimization via `sharp`) and login. For both images, check that Docker Hub still rebuilds the tag ("Last pushed" less than a few weeks ago). |
| by mid-2029 | **PostgreSQL 17 ends on 2029-11-08.** Plan the major upgrade (dump and restore into a new database resource, switch the app to the new internal URL). |
| yearly | Compare this table and [section 1](#1-which-images-run) with the current data from endoflife.date and review the ignored findings in [section 7](#7-ignored-findings) again. |

The end-of-life check reports 60 days before every end anyway; the table is meant to keep
a switch from happening only under time pressure.

## 7. Ignored findings

Every finding ignored in Coolify or closed in Dependabot is listed here with its reason.
Findings are always ignored per advisory ID, never a whole package.

### Application

| Advisory | Package | Reason |
|---|---|---|
| GHSA-c6wh-w8c3-cv3g (CVE-2026-144291) | `glob` 7.2.3, via `exceljs` → `archiver-utils` and `exceljs` → `unzipper` → `fstream` → `rimraf` | The flaw only applies when glob is called with an `ignore` option and curly braces in the start path. ExcelJS never reaches glob: archiver calls glob only in `directory()`/`glob()`, ExcelJS only uses `append()`/`file()`; fstream (with `rimraf`) only writes to disk with `unzipper.Extract`, ExcelJS only uses `unzipper.Parse` as a stream. Uploaded Excel files don't reach glob. The fix needs glob 14 (major jump); `exceljs` 4.4.0 is the newest version. Check again when ExcelJS publishes a new version. Dependabot alert closed as "Risk is tolerable". |

### Database

All advisories for `stdlib` (go1.24.6) and `golang.org/x/sys` (v0.1.0) in the image
`postgres:17-alpine`. They are in the program `gosu` 1.20, which is Go-based. `docker-entrypoint.sh`
calls it exactly once at container start to switch from `root` to the user `postgres`.
gosu opens no network connection, uses no TLS and processes no input apart from the
fixed start arguments. The affected parts of the Go standard library (`crypto/tls`, `net/http`,
`net/url`, `archive/*` …) are never executed. The findings only go away when Docker Hub ships a
gosu built with a newer Go; then remove the ignore entries.

<details>
<summary>Ignored advisory IDs (61)</summary>

GO-2025-4006, GO-2025-4007, GO-2025-4008, GO-2025-4009, GO-2025-4010, GO-2025-4011, GO-2025-4012,
GO-2025-4013, GO-2025-4014, GO-2025-4015, GO-2025-4155, GO-2025-4175, GO-2026-4337, GO-2026-4340,
GO-2026-4341, GO-2026-4342, GO-2026-4601, GO-2026-4602, GO-2026-4603, GO-2026-4864, GO-2026-4865,
GO-2026-4869, GO-2026-4870, GO-2026-4918, GO-2026-4946, GO-2026-4947, GO-2026-4970, GO-2026-4971,
GO-2026-4976, GO-2026-4977, GO-2026-4980, GO-2026-4981, GO-2026-4982, GO-2026-4986, GO-2026-5024,
GO-2026-5026, GO-2026-5037, GO-2026-5038, GO-2026-5039, GO-2026-5856, GO-2026-5972, GO-2026-6088,
GO-2026-6089, GO-2026-6090, GO-2026-6091, GO-2026-6218, GO-2026-6599, GO-2026-6600, GO-2026-6603,
GO-2026-6604, GO-2026-6605, GO-2026-6607, GO-2026-6608, GO-2026-6609, GO-2026-6610, GO-2026-6611,
GO-2026-6612, GO-2026-6613, GO-2026-6617, GO-2026-6809, GO-2026-6859

</details>

The OS findings of the database (`libssl3`, `libcrypto3`, `libxml2`, `busybox`, `ssl_client`) are
**not** ignored: there are fixes for them in Alpine; they go away with the next rebuild of
`postgres:17-alpine` on Docker Hub ([section 3](#database-image)).
