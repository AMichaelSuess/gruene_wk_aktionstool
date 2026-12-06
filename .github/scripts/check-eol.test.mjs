// Unit tests for .github/scripts/check-eol.mjs (run: npm run test:scripts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluate, parseFromLines, parseImage, parseOsRelease } from "./check-eol.mjs";

const today = new Date("2026-12-06T00:00:00Z");

describe("parseFromLines", () => {
  it("returns external base images and skips references to earlier build stages", () => {
    const dockerfile = [
      "FROM node:24-bookworm-slim@sha256:abc AS base",
      "RUN apt-get update",
      "FROM base AS builder",
      "FROM base AS runner",
    ].join("\n");
    assert.deepEqual(parseFromLines(dockerfile), ["node:24-bookworm-slim@sha256:abc"]);
  });

  it("handles --platform and several external images", () => {
    const dockerfile = "FROM --platform=linux/amd64 node:24-alpine AS build\nFROM nginx:1.30-alpine\n";
    assert.deepEqual(parseFromLines(dockerfile), ["node:24-alpine", "nginx:1.30-alpine"]);
  });
});

describe("parseImage", () => {
  it("derives the release cycle from series tags and ignores the digest", () => {
    assert.deepEqual(parseImage("node:24-bookworm-slim@sha256:abc"), {
      ref: "node:24-bookworm-slim@sha256:abc",
      repo: "node",
      tag: "24-bookworm-slim",
      cycle: "24",
    });
    assert.equal(parseImage("nginx:1.30-alpine").cycle, "1.30");
    assert.equal(parseImage("docker.io/library/postgres:17-alpine").repo, "postgres");
  });

  it("rejects images without a tag or with a tag that names no release series", () => {
    assert.throws(() => parseImage("postgres"), /no tag/);
    assert.throws(() => parseImage("registry.example.org:5000/postgres"), /no tag/);
    assert.throws(() => parseImage("node:latest"), /does not name a release series/);
    assert.throws(() => parseImage("node:lts-slim"), /does not name a release series/);
  });
});

describe("parseOsRelease", () => {
  it("maps Alpine to its minor series", () => {
    const osRelease = 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.24.4\n';
    assert.deepEqual(parseOsRelease(osRelease), { product: "alpine-linux", cycle: "3.24" });
  });

  it("maps Debian and Ubuntu to their release", () => {
    const debian = 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nVERSION_ID="12"\nID=debian\n';
    assert.deepEqual(parseOsRelease(debian), { product: "debian", cycle: "12" });
    assert.deepEqual(parseOsRelease('ID=ubuntu\nVERSION_ID="24.04"\n'), { product: "ubuntu", cycle: "24.04" });
  });

  it("rejects unknown distributions and releases without VERSION_ID", () => {
    assert.throws(() => parseOsRelease("ID=fedora\nVERSION_ID=41\n"), /no endoflife.date product/);
    assert.throws(() => parseOsRelease("ID=debian\nPRETTY_NAME=\"Debian GNU/Linux trixie/sid\"\n"), /no VERSION_ID/);
  });
});

describe("evaluate", () => {
  const nginx = [
    { name: "1.31", isEol: false, eolFrom: null },
    { name: "1.30", isEol: false, eolFrom: null },
    { name: "1.27", isEol: true, eolFrom: "2025-06-24" },
  ];

  it("passes a supported series without an announced end date", () => {
    assert.equal(evaluate({ product: "nginx", cycle: "1.30", releases: nginx, today }).ok, true);
  });

  it("fails an end-of-life series (a frozen tag)", () => {
    const r = evaluate({ product: "nginx", cycle: "1.27", releases: nginx, today });
    assert.equal(r.ok, false);
    assert.match(r.message, /END OF LIFE since 2025-06-24/);
  });

  it("fails nginx mainline (odd minor) even while it is supported", () => {
    const r = evaluate({ product: "nginx", cycle: "1.31", releases: nginx, today });
    assert.equal(r.ok, false);
    assert.match(r.message, /mainline/);
  });

  it("fails a non-LTS Node.js major", () => {
    const releases = [{ name: "25", isEol: false, isLts: false, eolFrom: "2027-06-01" }];
    assert.match(evaluate({ product: "nodejs", cycle: "25", releases, today }).message, /not an LTS/);
  });

  it("fails within the warning window before the announced end date", () => {
    const releases = [{ name: "3.22", isEol: false, eolFrom: "2027-01-15" }];
    const r = evaluate({ product: "alpine-linux", cycle: "3.22", releases, today, warnDays: 60 });
    assert.equal(r.ok, false);
    assert.match(r.message, /in 40 days/);
  });

  it("passes when the end date is beyond the warning window", () => {
    const releases = [{ name: "24", isEol: false, isLts: true, eolFrom: "2028-04-30" }];
    assert.equal(evaluate({ product: "nodejs", cycle: "24", releases, today }).ok, true);
  });

  it("judges a major-only tag by the newest matching minor, compared numerically (3.10 > 3.7)", () => {
    const releases = [
      { name: "3.5", isEol: true, eolFrom: "2026-03-26" },
      { name: "3.10", isEol: false, eolFrom: null },
      { name: "3.7", isEol: false, eolFrom: null },
    ];
    const r = evaluate({ product: "example", cycle: "3", releases, today });
    assert.equal(r.ok, true);
    assert.match(r.message, /→ 3\.10/);
  });

  it("fails an unknown series", () => {
    assert.match(evaluate({ product: "nginx", cycle: "1.99", releases: nginx, today }).message, /unknown release series/);
  });
});
