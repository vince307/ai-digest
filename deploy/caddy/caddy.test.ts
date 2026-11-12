// Static checks of the portal's Caddy config (F-01 phase 6). `caddy validate` runs in Docker by hand
// (deploy/README.md § 16); these tests pin what it cannot: no host literal, the closed health route, the headers.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(resolve("deploy/caddy", p), "utf8");
const caddyfile = read("Caddyfile");
const site = read("sites/ai-digest-portal.caddy");
const code = (text: string) =>
  text
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

describe("portal Caddy config", () => {
  it("takes the bind address and the domain from the environment", () => {
    expect(caddyfile).toContain("default_bind {$AI_DIGEST_PORTAL_BIND}");
    expect(caddyfile).toContain("import sites/*.caddy");
    expect(site).toMatch(/^\{\$AI_DIGEST_PORTAL_DOMAIN\} \{/m);
  });

  it("proxies only to the loopback upstream on 3100", () => {
    expect(site).toContain("reverse_proxy 127.0.0.1:3100");
    expect(code(site).match(/reverse_proxy/g)).toHaveLength(1);
  });

  it("answers 404 on /api/health* before the proxy", () => {
    const matcher = site.indexOf("@health path /api/health*");
    const respond = site.indexOf("respond @health 404");
    expect(matcher).toBeGreaterThanOrEqual(0);
    expect(respond).toBeGreaterThan(matcher);
    expect(respond).toBeLessThan(site.indexOf("reverse_proxy"));
  });

  it("sets the security headers and drops Server", () => {
    for (const h of [
      "Strict-Transport-Security",
      "X-Content-Type-Options nosniff",
      "Referrer-Policy no-referrer",
      "X-Frame-Options DENY",
      'X-Robots-Tag "noindex, nofollow"',
      "-Server",
    ]) {
      expect(site).toContain(h);
    }
  });

  it("carries no hostname or address literal", () => {
    for (const text of [code(caddyfile), code(site)]) {
      const stripped = text.replace(/127\.0\.0\.1/g, "").replace(/\{\$[A-Z_]+\}/g, "");
      expect(stripped).not.toMatch(/\b[a-z0-9-]+(\.[a-z0-9-]+)+\b/i);
      expect(stripped).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    }
  });
});
