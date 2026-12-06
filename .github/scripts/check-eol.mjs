#!/usr/bin/env node
// Base-image end-of-life check (run monthly by .github/workflows/eol-check.yml).
//
// A series tag (e.g. `node:24-alpine`) only receives patches while its
// release series is supported. Once the series ends, Docker Hub stops
// rebuilding the tag and every deploy ships the same frozen image — with no
// warning from Coolify's image scan, Dependabot or anything else. This script
// checks every series this app runs against https://endoflife.date — the image
// itself (Node.js, PostgreSQL) and the OS release inside it (Debian, Alpine) —
// and exits non-zero when one is end-of-life, ends within WARN_DAYS, or is a
// series we must not run (nginx mainline, non-LTS Node.js). The failed
// scheduled run is the alert.
//
// Usage: node .github/scripts/check-eol.mjs   (needs network and Docker)
// See docs/deployment/image-maintenance.md.

import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Docker image repository → endoflife.date product slug. */
export const PRODUCTS = {
  nginx: "nginx",
  node: "nodejs",
  postgres: "postgresql",
  python: "python",
  redis: "redis",
};

/** OS release (`ID` in /etc/os-release) → endoflife.date product slug. */
export const OS_PRODUCTS = {
  alpine: "alpine-linux",
  debian: "debian",
  ubuntu: "ubuntu",
};

/**
 * Images Coolify runs for this app that are NOT built from a Dockerfile in
 * this repo. Only this app's own resources — the server's shared
 * infrastructure (Traefik, Coolify itself) is checked elsewhere.
 * Keep in sync with the table in docs/deployment/image-maintenance.md.
 */
export const EXTRA_IMAGES = ["postgres:17-alpine"];

/** Fail this many days before a series' announced end-of-life date. */
export const WARN_DAYS = 60;

const API = "https://endoflife.date/api/v1/products";

/** Extract the external base images from a Dockerfile (skips `FROM <stage>` references). */
export function parseFromLines(dockerfile) {
  const stages = new Set();
  const images = [];
  for (const line of dockerfile.split("\n")) {
    const m = line.match(/^\s*FROM\s+(?:--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i);
    if (!m) continue;
    const [, ref, alias] = m;
    if (!stages.has(ref.toLowerCase())) images.push(ref);
    if (alias) stages.add(alias.toLowerCase());
  }
  return images;
}

/** Split `repo:tag[@digest]` into repo, tag and release cycle. */
export function parseImage(ref) {
  const withoutDigest = ref.split("@")[0];
  const colon = withoutDigest.lastIndexOf(":");
  if (colon === -1 || withoutDigest.slice(colon).includes("/")) {
    throw new Error(`${ref}: no tag — pin a release series (e.g. node:24-alpine)`);
  }
  const repo = withoutDigest
    .slice(0, colon)
    .replace(/^docker\.io\//, "")
    .replace(/^library\//, "");
  const tag = withoutDigest.slice(colon + 1);
  const cycle = tag.replace(/^v/, "").split("-")[0];
  if (!/^\d+(\.\d+)?$/.test(cycle)) {
    throw new Error(`${ref}: tag "${tag}" does not name a release series (e.g. 24, 1.30, 17)`);
  }
  return { ref, repo, tag, cycle };
}

/**
 * Map the content of an image's /etc/os-release to an endoflife.date product
 * and release cycle: Alpine `3.24.4` → `3.24`, Debian `12` → `12`, Ubuntu
 * `24.04` → `24.04`.
 */
export function parseOsRelease(osRelease) {
  const fields = {};
  for (const line of osRelease.split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) fields[m[1]] = m[2].trim().replace(/^"(.*)"$/, "$1");
  }
  const product = OS_PRODUCTS[fields.ID];
  if (!product) {
    throw new Error(`OS "${fields.ID ?? "unknown"}" has no endoflife.date product mapped — add it to OS_PRODUCTS`);
  }
  if (!fields.VERSION_ID) {
    throw new Error(`${fields.ID}: no VERSION_ID in /etc/os-release (testing/rolling release?)`);
  }
  const cycle =
    product === "alpine-linux" ? fields.VERSION_ID.split(".").slice(0, 2).join(".") : fields.VERSION_ID;
  return { product, cycle };
}

function compareVersionsDesc(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Evaluate one release cycle against the product's endoflife.date releases.
 * A major-only tag (e.g. `postgres:17`) floats to the newest matching minor,
 * so the newest release that starts with the cycle is the one that counts.
 * @returns {{ok: boolean, message: string}}
 */
export function evaluate({ product, cycle, releases, today = new Date(), warnDays = WARN_DAYS }) {
  const matching = releases
    .filter((r) => r.name === cycle || r.name.startsWith(`${cycle}.`))
    .sort((a, b) => compareVersionsDesc(a.name, b.name));
  if (matching.length === 0) {
    return { ok: false, message: `${product} ${cycle}: unknown release series on endoflife.date` };
  }
  const release = matching[0];
  const label = release.name === cycle ? `${product} ${cycle}` : `${product} ${cycle} (→ ${release.name})`;

  if (release.isEol) {
    return { ok: false, message: `${label}: END OF LIFE since ${release.eolFrom ?? "unknown date"}` };
  }
  if (product === "nginx" && Number(cycle.split(".")[1]) % 2 === 1) {
    return { ok: false, message: `${label}: mainline series (odd minor) — use the current stable (even) series` };
  }
  if (product === "nodejs" && !release.isLts) {
    return { ok: false, message: `${label}: not an LTS release — use an even-numbered LTS major` };
  }
  if (release.eolFrom) {
    const daysLeft = Math.floor((Date.parse(release.eolFrom) - today.getTime()) / 86_400_000);
    if (daysLeft < warnDays) {
      return { ok: false, message: `${label}: end of life on ${release.eolFrom} (in ${daysLeft} days)` };
    }
    return { ok: true, message: `${label}: supported until ${release.eolFrom}` };
  }
  return { ok: true, message: `${label}: supported (no end date announced yet)` };
}

async function fetchReleases(product) {
  const res = await fetch(`${API}/${product}`);
  if (!res.ok) throw new Error(`endoflife.date ${product}: HTTP ${res.status}`);
  return (await res.json()).result.releases;
}

/** Pull the image and read the OS release it is built on. */
function osCycle(ref) {
  execFileSync("docker", ["pull", "-q", ref], { stdio: ["ignore", "ignore", "inherit"] });
  const osRelease = execFileSync("docker", ["run", "--rm", "--entrypoint", "cat", ref, "/etc/os-release"], {
    encoding: "utf8",
  });
  return parseOsRelease(osRelease);
}

async function main() {
  const dockerfiles = execFileSync("git", ["ls-files", "*Dockerfile"], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
  const refs = new Set(EXTRA_IMAGES);
  for (const file of dockerfiles) for (const ref of parseFromLines(readFileSync(file, "utf8"))) refs.add(ref);

  const checks = new Map(); // "product cycle" → {product, cycle, usedBy:Set}
  const add = (product, cycle, usedBy) => {
    const key = `${product} ${cycle}`;
    if (!checks.has(key)) checks.set(key, { product, cycle, usedBy: new Set() });
    checks.get(key).usedBy.add(usedBy);
  };

  const errors = [];
  for (const ref of [...refs].sort()) {
    try {
      const image = parseImage(ref);
      const product = PRODUCTS[image.repo];
      if (!product) throw new Error(`${ref}: no endoflife.date product mapped — add "${image.repo}" to PRODUCTS`);
      const label = ref.split("@")[0];
      add(product, image.cycle, label);
      const os = osCycle(ref);
      add(os.product, os.cycle, label);
    } catch (err) {
      errors.push(err.message);
    }
  }

  const releasesByProduct = new Map();
  const results = [];
  for (const { product, cycle, usedBy } of checks.values()) {
    try {
      if (!releasesByProduct.has(product)) releasesByProduct.set(product, await fetchReleases(product));
      const result = evaluate({ product, cycle, releases: releasesByProduct.get(product) });
      results.push({ ...result, usedBy: [...usedBy].join(", ") });
    } catch (err) {
      errors.push(err.message);
    }
  }

  const lines = [
    ...results.map((r) => `${r.ok ? "✅" : "❌"} ${r.message}  [${r.usedBy}]`),
    ...errors.map((e) => `❌ ${e}`),
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Base image end-of-life check\n\n${lines.map((l) => `- ${l}`).join("\n")}\n`,
    );
  }

  const failed = results.filter((r) => !r.ok).length + errors.length;
  if (failed > 0) {
    console.error(`\n${failed} problem(s). See docs/deployment/image-maintenance.md for how to move to a supported series.`);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
