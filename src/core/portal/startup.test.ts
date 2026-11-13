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
    expect(log).toHaveBeenCalledWith("portal: start config=ok");
    expect(logError).not.toHaveBeenCalled();
  });

  it("prints config=invalid and the sorted variable names, never a value, when config is missing", () => {
    const log = vi.fn();
    const logError = vi.fn();
    logStartup({ ...GOOD, SMTP_HOST: undefined, PORTAL_LOGIN_EMAIL: "" }, { log, logError });
    expect(log).toHaveBeenCalledWith("portal: start config=invalid");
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
    expect(out).toHaveBeenCalledWith(expect.stringMatching(/^portal: start config=(ok|invalid)$/));
  });
});
