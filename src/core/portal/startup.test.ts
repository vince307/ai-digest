import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { register } from "../../instrumentation";
import { resetPortalLog } from "./log";
import { logStartup } from "./startup";

const GOOD = {
  AI_DIGEST_ROOT: "/x/root",
  SMTP_HOST: "h.invalid",
  SMTP_PORT: "465",
  SMTP_USER: "u",
  SMTP_PASS: "planted-secret-pass",
  MAIL_FROM: "a@b.invalid",
  MAIL_TO: "c@d.invalid",
  PORTAL_LOGIN_EMAIL: "o@e.invalid",
  PORTAL_PUBLIC_URL: "https://portal.invalid",
};

describe("logStartup", () => {
  beforeEach(() => resetPortalLog());

  it("prints config=ok with no problems line for a complete environment", () => {
    const log = vi.fn();
    const logError = vi.fn();
    logStartup(GOOD, { log, logError });
    expect(log).toHaveBeenCalledWith("portal: start config=ok build=none");
    expect(logError).not.toHaveBeenCalled();
  });

  it("prints the first 12 hex of the build sha when the image carries one", () => {
    const log = vi.fn();
    logStartup({ ...GOOD, AI_DIGEST_BUILD_SHA: "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e" }, { log, logError: vi.fn() });
    expect(log).toHaveBeenCalledWith("portal: start config=ok build=0b9e7d6c5a43");
  });

  it("prints build=none for a malformed build sha", () => {
    const log = vi.fn();
    logStartup({ ...GOOD, AI_DIGEST_BUILD_SHA: "../x" }, { log, logError: vi.fn() });
    expect(log).toHaveBeenCalledWith("portal: start config=ok build=none");
  });

  it("prints config=invalid and the sorted variable names, never a value, when config is missing", () => {
    const log = vi.fn();
    const logError = vi.fn();
    logStartup({ ...GOOD, SMTP_HOST: undefined, PORTAL_LOGIN_EMAIL: "" }, { log, logError });
    expect(log).toHaveBeenCalledWith("portal: start config=invalid build=none");
    const all = logError.mock.calls.map((c) => String(c[0])).join("\n");
    expect(all).toMatch(/portal: config missing or invalid: .*PORTAL_LOGIN_EMAIL/);
    expect(all).toMatch(/SMTP_HOST/);
    expect(all).not.toContain("planted-secret-pass");
  });

  it("never throws, even when the logger itself throws", () => {
    const boom = () => {
      throw new Error("sink closed");
    };
    expect(() => logStartup({}, { log: boom, logError: boom })).not.toThrow();
  });
});

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("prints nothing outside the node runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    await register();
    expect(out).not.toHaveBeenCalled();
  });

  it("prints the start line in the node runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    await register();
    expect(out).toHaveBeenCalledWith(expect.stringMatching(/^portal: start config=(ok|invalid) build=(none|[0-9a-f]{12})$/));
  });
});
