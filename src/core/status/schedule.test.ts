import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { nextDigest, nextDigestAt, SCHEDULE } from "./schedule";

const REPO = resolve(__dirname, "../../..");
const firstCalendar = (unit: string) => {
  const line = readFileSync(resolve(REPO, `deploy/systemd/${unit}.timer`), "utf8")
    .split("\n")
    .find((l) => l.startsWith("OnCalendar="))!;
  const m = /(\d\d:\d\d) (\S+)$/.exec(line)!;
  return { at: m[1], tz: m[2] };
};

describe("SCHEDULE", () => {
  it("equals the first OnCalendar of the daily and friday timers", () => {
    expect(firstCalendar("ai-digest-daily")).toEqual({ at: SCHEDULE.dailyAt, tz: SCHEDULE.tz });
    expect(firstCalendar("ai-digest-friday")).toEqual({ at: SCHEDULE.fridayAt, tz: SCHEDULE.tz });
    expect(firstCalendar("ai-digest-tuesday")).toEqual({ at: SCHEDULE.tuesdayAt, tz: SCHEDULE.tz });
  });
});

describe("nextDigestAt", () => {
  it("on a Friday before 06:00 is that day, after it the next Friday (winter)", () => {
    expect(nextDigestAt(new Date("2026-11-13T04:00:00Z")).toISOString()).toBe("2026-11-13T05:00:00.000Z");
    expect(nextDigestAt(new Date("2026-11-13T05:00:00Z")).toISOString()).toBe("2026-11-20T05:00:00.000Z");
    expect(nextDigestAt(new Date("2026-11-14T10:00:00Z")).toISOString()).toBe("2026-11-20T05:00:00.000Z");
  });
  it("follows DST: 06:00 Warsaw is 04:00Z in summer and 05:00Z in winter", () => {
    expect(nextDigestAt(new Date("2026-10-23T12:00:00Z")).toISOString()).toBe("2026-10-30T05:00:00.000Z"); // last Fri of Oct, after DST end on 25 Oct
    expect(nextDigestAt(new Date("2026-10-20T12:00:00Z")).toISOString()).toBe("2026-10-23T04:00:00.000Z");
    expect(nextDigestAt(new Date("2026-03-24T12:00:00Z")).toISOString()).toBe("2026-03-27T05:00:00.000Z"); // DST starts 29 Mar
    expect(nextDigestAt(new Date("2026-03-27T12:00:00Z")).toISOString()).toBe("2026-04-03T04:00:00.000Z");
  });
});

describe("nextDigest with the Tuesday slot", () => {
  const t = (iso: string, tuesday: boolean) => {
    const n = nextDigest(new Date(iso), { tuesday });
    return `${n.at.toISOString()} ${n.slot}`;
  };
  it("without tuesday is Friday only, with it the next Tuesday or Friday", () => {
    expect(t("2026-11-23T10:00:00Z", false)).toBe("2026-11-27T05:00:00.000Z 5"); // Monday
    expect(t("2026-11-23T10:00:00Z", true)).toBe("2026-11-24T05:00:00.000Z 2");
    expect(t("2026-11-24T04:59:00Z", true)).toBe("2026-11-24T05:00:00.000Z 2"); // Tuesday before 06:00
    expect(t("2026-11-24T05:01:00Z", true)).toBe("2026-11-27T05:00:00.000Z 5"); // Tuesday after
    expect(t("2026-11-26T12:00:00Z", true)).toBe("2026-11-27T05:00:00.000Z 5"); // Thursday
    expect(t("2026-11-27T05:01:00Z", true)).toBe("2026-12-01T05:00:00.000Z 2"); // Friday after 06:00
    expect(t("2026-11-29T12:00:00Z", true)).toBe("2026-12-01T05:00:00.000Z 2"); // Sunday
  });
  it("follows DST for the Tuesday slot", () => {
    expect(t("2026-10-26T12:00:00Z", true)).toBe("2026-10-27T05:00:00.000Z 2"); // after DST end
    expect(t("2026-10-19T12:00:00Z", true)).toBe("2026-10-20T04:00:00.000Z 2");
  });
  it("nextDigestAt defaults to Friday only", () => {
    expect(nextDigestAt(new Date("2026-11-23T10:00:00Z")).toISOString()).toBe("2026-11-27T05:00:00.000Z");
  });
});
