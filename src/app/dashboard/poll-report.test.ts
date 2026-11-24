import { describe, expect, it, vi } from "vitest";
import { createPollReporter } from "./poll-report";

describe("createPollReporter", () => {
  it("reports http_<n> once per page load", () => {
    const report = vi.fn(async () => true);
    const r = createPollReporter(report);
    r({ status: 502 });
    r({ status: 503 });
    r("network");
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith({ kind: "poll", reason: "http_502" });
  });

  it("reports network for a throw", () => {
    const report = vi.fn(async () => true);
    createPollReporter(report)("network");
    expect(report).toHaveBeenCalledWith({ kind: "poll", reason: "network" });
  });

  it("reports nothing for a 401", () => {
    const report = vi.fn(async () => true);
    createPollReporter(report)({ status: 401 });
    expect(report).not.toHaveBeenCalled();
  });
});
