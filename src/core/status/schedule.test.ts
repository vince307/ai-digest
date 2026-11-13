import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { nextDigestAt, SCHEDULE } from "./schedule";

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
