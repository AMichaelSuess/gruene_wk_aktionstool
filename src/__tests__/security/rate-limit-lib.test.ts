/**
 * Security tests: shared rate limiter (src/lib/rate-limit.ts)
 *
 * - The key is the last address in X-Forwarded-For, appended by the proxy
 *   (Traefik). Entries before it, forged by the client, don't change it.
 * - The map doesn't grow without limit.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { clientIp, createFailureCounter, createRateLimiter } from "@/lib/rate-limit";

function req(headers: Record<string, string>) {
  return new Request("http://localhost:3000/", { headers });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("clientIp", () => {
  it("takes the last entry from X-Forwarded-For (set by the proxy)", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientIp(req({ "x-forwarded-for": "2.2.2.2,9.9.9.9 " }))).toBe("9.9.9.9");
  });

  it("single address and fallbacks", () => {
    expect(clientIp(req({ "x-forwarded-for": "10.0.0.1" }))).toBe("10.0.0.1");
    expect(clientIp(req({ "x-real-ip": "10.0.0.2" }))).toBe("10.0.0.2");
    expect(clientIp(req({}))).toBe("unknown");
  });
});

describe("createRateLimiter", () => {
  it("forged X-Forwarded-For prefixes share one counter", () => {
    const isLimited = createRateLimiter(30, 60_000);
    for (let i = 0; i < 30; i++) {
      expect(isLimited(clientIp(req({ "x-forwarded-for": `1.1.1.${i}, 9.9.9.9` })))).toBe(false);
    }
    expect(isLimited(clientIp(req({ "x-forwarded-for": "2.2.2.2, 9.9.9.9" })))).toBe(true);
  });

  it("window expires — allowed again afterwards", () => {
    vi.useFakeTimers();
    const isLimited = createRateLimiter(1, 1_000);
    expect(isLimited("a")).toBe(false);
    expect(isLimited("a")).toBe(true);
    vi.advanceTimersByTime(1_001);
    expect(isLimited("a")).toBe(false);
  });

  it("limits the number of keys and cleans up expired ones", () => {
    vi.useFakeTimers();
    const isLimited = createRateLimiter(5, 1_000, 100);

    for (let i = 0; i < 100; i++) expect(isLimited(`k${i}`)).toBe(false);
    // map full, nothing expired → new keys are rejected
    expect(isLimited("neu")).toBe(true);
    // known keys keep working
    expect(isLimited("k1")).toBe(false);

    // after expiry, old entries are removed and new ones accepted again
    vi.advanceTimersByTime(1_001);
    expect(isLimited("neu")).toBe(false);
  });

  it("twice as many keys as there is room for don't blow up the memory", () => {
    // Small map: once full, every new key scans it all (quadratic), and
    // 10 000 keys took seconds of CPU, which timed out on a busy build server
    const isLimited = createRateLimiter(5, 60_000, 1_000);
    let blocked = 0;
    for (let i = 0; i < 2_000; i++) if (isLimited(`ip-${i}`)) blocked++;
    expect(blocked).toBe(1_000);
  });
});

describe("createFailureCounter", () => {
  it("blocks after `limit` failures until the window expires", () => {
    vi.useFakeTimers();
    const counter = createFailureCounter(3, 1_000, 100);
    for (let i = 0; i < 3; i++) {
      expect(counter.isBlocked("a")).toBe(false);
      counter.recordFailure("a");
    }
    expect(counter.isBlocked("a")).toBe(true);
    vi.advanceTimersByTime(1_001);
    expect(counter.isBlocked("a")).toBe(false);
  });

  it("full map doesn't block uninvolved keys (no global login outage)", () => {
    const counter = createFailureCounter(5, 60_000, 100);
    // flood: 1 000 different keys with one failure each
    for (let i = 0; i < 1_000; i++) counter.recordFailure(`flut-${i}`);
    expect(counter.isBlocked("admin@example.org")).toBe(false);
  });

  it("stays limited to maxKeys under a flood and evicts the oldest entries", () => {
    const counter = createFailureCounter(1, 60_000, 100);
    counter.recordFailure("alt");
    for (let i = 0; i < 100; i++) counter.recordFailure(`flut-${i}`);
    // "alt" was evicted as the oldest entry, the newest is still blocked
    expect(counter.isBlocked("alt")).toBe(false);
    expect(counter.isBlocked("flut-99")).toBe(true);
  });
});
