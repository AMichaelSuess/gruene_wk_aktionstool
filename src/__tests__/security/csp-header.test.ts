/**
 * Security tests: Content-Security-Policy header
 *
 * Checks that the CSP header contains all required directives
 * and that no dangerous directives are set.
 */
import { describe, it, expect } from "vitest";
import nextConfig from "../../../next.config";
import { tileSourceForCsp } from "@/lib/map-config";

describe("CSP Header Configuration", () => {
  it("should have a Content-Security-Policy header configured", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)");
    expect(catchAllRoute).toBeDefined();

    const cspHeader = catchAllRoute!.headers.find(
      (h) => h.key === "Content-Security-Policy"
    );
    expect(cspHeader).toBeDefined();
    expect(cspHeader!.value).toBeTruthy();
  });

  it("should contain default-src 'self'", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("default-src 'self'");
  });

  it("should contain script-src 'self'", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("script-src 'self'");
  });

  it("should contain style-src 'self' 'unsafe-inline' for Leaflet compatibility", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("should contain img-src 'self' data: https: for Leaflet marker icons", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("img-src 'self' data: https:");
  });

  it("should contain connect-src 'self' https://tile.openstreetmap.de for map tiles", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain(
      "connect-src 'self' https://tile.openstreetmap.de"
    );
  });

  it("should contain font-src 'self'", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("font-src 'self'");
  });

  it("should contain frame-src 'none'", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).toContain("frame-src 'none'");
  });

  it("should NOT contain 'unsafe-eval' (XSS vector)", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("should NOT contain nonce (out of scope per D-04)", async () => {
    const headersConfig = await nextConfig.headers!();
    const catchAllRoute = headersConfig.find((h) => h.source === "/((?!embed).*)")!;
    const csp = catchAllRoute.headers.find(
      (h) => h.key === "Content-Security-Policy"
    )!.value;
    expect(csp).not.toContain("nonce");
  });
});

describe("HSTS", () => {
  it("sets Strict-Transport-Security (1 year) on all routes, including /embed", async () => {
    const headers = await nextConfig.headers!();
    for (const route of headers) {
      const hsts = route.headers.find((h) => h.key === "Strict-Transport-Security");
      expect(hsts?.value).toBe("max-age=31536000; includeSubDomains");
    }
  });
});

describe("X-Powered-By", () => {
  it("does not reveal the framework (poweredByHeader: false)", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});

describe("img-src", () => {
  it("allows images only from the own domain and the map tile server", async () => {
    const headersConfig = await nextConfig.headers!();
    for (const route of headersConfig) {
      const csp = route.headers.find((h) => h.key === "Content-Security-Policy")!.value;
      const imgSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("img-src"));
      expect(imgSrc).toBe("img-src 'self' data: https://tile.openstreetmap.de");
    }
  });
});

describe("tileSourceForCsp", () => {
  it("takes the scheme and host of the tile URL", () => {
    expect(tileSourceForCsp("https://tile.openstreetmap.de/{z}/{x}/{y}.png")).toBe(
      "https://tile.openstreetmap.de"
    );
    expect(
      tileSourceForCsp(
        "https://sgx.geodatenzentrum.de/wmts_basemapde/tile/1.0.0/x/default/GLOBAL_WEBMERCATOR/{z}/{y}/{x}.png"
      )
    ).toBe("https://sgx.geodatenzentrum.de");
  });

  it("turns the subdomain placeholder {s} into a wildcard host", () => {
    expect(tileSourceForCsp("https://{s}.tile.example.org/{z}/{x}/{y}.png")).toBe(
      "https://*.tile.example.org"
    );
  });

  it("rejects http and hosts that could break the CSP", () => {
    expect(() => tileSourceForCsp("http://tile.example.org/{z}/{x}/{y}.png")).toThrow();
    expect(() => tileSourceForCsp("https://a.org;script-src */{z}.png")).toThrow();
    expect(() => tileSourceForCsp("https://a.org *.evil.com/{z}.png")).toThrow();
  });
});
