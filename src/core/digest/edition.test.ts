import { describe, expect, it } from "vitest";
import type { EditionRow } from "../db/editions";
import { EDITION_LABEL, SLOT_SHORT, SLOT_WORD, editionFor, editionSendState, hasTuesday, legacyState, membership, missingEditionState, orphanedEditions, parseEdition } from "./edition";

const ed = (label: string, over: Partial<EditionRow> = {}): EditionRow => {
  const m = /^(\d{4}-W\d{2})-([25])$/.exec(label)!;
  return { label, week: m[1]!, slot: Number(m[2]) as 2 | 5, path: "p", createdAt: "2026-12-01T05:00:00.000Z", builtAt: "2026-12-01T05:00:00.000Z", sendStartedAt: null, sentAt: null, ...over };
};
const T = (s: string) => `2026-12-${s}.000Z`;

describe("editionFor: the week from Warsaw time, the slot from the caller only", () => {
  const cases: [string, string, string][] = [
    ["Monday", "2026-11-30T12:00:00Z", "2026-W49-5"],
    ["Tuesday", "2026-12-01T12:00:00Z", "2026-W49-5"],
    ["Wednesday", "2026-12-02T12:00:00Z", "2026-W49-5"],
    ["Thursday", "2026-12-03T12:00:00Z", "2026-W49-5"],
    ["Friday", "2026-12-04T12:00:00Z", "2026-W49-5"],
    ["Saturday", "2026-12-05T12:00:00Z", "2026-W49-5"],
    ["Sunday", "2026-12-06T12:00:00Z", "2026-W49-5"],
  ];
  for (const [day, iso, label] of cases) {
    it(`${day}: default slot is Friday, slot 2 is Tuesday of the same week`, () => {
      expect(editionFor(new Date(iso)).label).toBe(label);
      expect(editionFor(new Date(iso), 2).label).toBe("2026-W49-2");
      expect(editionFor(new Date(iso), 2)).toEqual({ week: "2026-W49", slot: 2, label: "2026-W49-2" });
      expect(editionFor(new Date(iso))).toEqual({ week: "2026-W49", slot: 5, label });
    });
  }

  it("the hour around Warsaw midnight moves the week, not the slot", () => {
    expect(editionFor(new Date("2026-12-06T22:59:00Z")).label).toBe("2026-W49-5");
    expect(editionFor(new Date("2026-12-06T23:00:00Z")).label).toBe("2026-W50-5");
    expect(editionFor(new Date("2026-12-06T23:00:00Z"), 2).label).toBe("2026-W50-2");
  });

  it("both DST Sundays", () => {
    expect(editionFor(new Date("2026-03-28T23:30:00Z")).week).toBe("2026-W13"); // Sun 00:30 CET
    expect(editionFor(new Date("2026-03-29T22:30:00Z")).week).toBe("2026-W14"); // Mon 00:30 CEST
    expect(editionFor(new Date("2026-10-25T22:30:00Z")).week).toBe("2026-W43"); // Sun 23:30 CET after the shift
    expect(editionFor(new Date("2026-10-25T23:30:00Z")).week).toBe("2026-W44"); // Mon 00:30 CET
  });

  it("Monday of ISO W01 belongs to that W01, and a 53-week year ends in W53", () => {
    expect(editionFor(new Date("2025-12-29T12:00:00Z")).label).toBe("2026-W01-5");
    expect(editionFor(new Date("2027-01-01T12:00:00Z")).label).toBe("2026-W53-5");
    expect(editionFor(new Date("2027-01-04T12:00:00Z"), 2).label).toBe("2027-W01-2");
  });

  it("labels sort lexically: W49-2 < W49-5 < W50-2", () => {
    const sorted = ["2026-W50-2", "2026-W49-5", "2026-W49-2"].sort();
    expect(sorted).toEqual(["2026-W49-2", "2026-W49-5", "2026-W50-2"]);
    expect("2026-W49-2" < "2026-W49-5" && "2026-W49-5" < "2026-W50-2").toBe(true);
  });
});

describe("parseEdition, words and hasTuesday", () => {
  it("parses a label and refuses others", () => {
    expect(parseEdition("2026-W49-2")).toEqual({ week: "2026-W49", slot: 2 });
    expect(parseEdition("2026-W49-5")).toEqual({ week: "2026-W49", slot: 5 });
    expect(parseEdition("2026-W49")).toBeNull();
    expect(parseEdition("2026-W49-3")).toBeNull();
    expect(EDITION_LABEL.test("2026-W49-5")).toBe(true);
    expect(EDITION_LABEL.test("2026-W49")).toBe(false);
  });
  it("names the slots", () => {
    expect(SLOT_WORD).toEqual({ 2: "wtorek", 5: "piątek" });
    expect(SLOT_SHORT).toEqual({ 2: "wt", 5: "pt" });
  });
  it("hasTuesday is false for a Friday-only or empty week", () => {
    expect(hasTuesday([])).toBe(false);
    expect(hasTuesday([ed("2026-W49-5")])).toBe(false);
    expect(hasTuesday([ed("2026-W49-2"), ed("2026-W49-5")])).toBe(true);
  });
});

describe("membership", () => {
  it("an unattributed claim goes to the open edition, else to the latest", () => {
    const tue = ed("2026-W49-2", { sentAt: T("01T06:00:00") });
    const fri = ed("2026-W49-5");
    expect(membership(["a", "b"], {}, [tue, fri])).toEqual({ "2026-W49-5": ["a", "b"] });
    const friSent = ed("2026-W49-5", { sentAt: T("04T06:00:00") });
    expect(membership(["a"], {}, [tue, friSent])).toEqual({ "2026-W49-5": ["a"] });
    const tueStarted = ed("2026-W49-2", { sendStartedAt: T("01T06:00:00") });
    expect(membership(["a"], {}, [tueStarted])).toEqual({ "2026-W49-2": ["a"] });
  });
  it("an open Tuesday edition takes the unattributed claims when Friday is not built", () => {
    expect(membership(["a"], {}, [ed("2026-W49-2")])).toEqual({ "2026-W49-2": ["a"] });
  });
  it("an attributed claim stays in its edition and the rest follow the open one", () => {
    const m = membership(["a", "b", "c"], { a: "2026-W49-2", b: "2026-W49-5" }, [ed("2026-W49-2"), ed("2026-W49-5")]);
    expect(m).toEqual({ "2026-W49-2": ["a"], "2026-W49-5": ["b", "c"] });
  });
  it("with no edition rows there is nothing to attribute to", () => {
    expect(membership(["a"], {}, [])).toEqual({});
  });
});

describe("editionSendState", () => {
  const week = (sentAt: string | null, sendStartedAt: string | null = null) => ({ sentAt, sendStartedAt });

  it("the edition's own markers win over the week row", () => {
    const sent = ed("2026-W49-5", { sentAt: T("04T06:00:00") });
    expect(editionSendState(sent, week(null), [sent])).toBe("sent");
    const started = ed("2026-W49-5", { sendStartedAt: T("04T06:00:00") });
    expect(editionSendState(started, week(T("04T07:00:00")), [started])).toBe("uncertain");
  });
  it("no markers and no week row or an unsent week row is fresh", () => {
    const e = ed("2026-W49-5");
    expect(editionSendState(e, undefined, [e])).toBe("fresh");
    expect(editionSendState(e, week(null), [e])).toBe("fresh");
  });
  it("a Tuesday certain failure plus a sent Friday: Tuesday stays fresh (the narrowed rule)", () => {
    const tue = ed("2026-W49-2", { builtAt: T("01T05:00:00") });
    const fri = ed("2026-W49-5", { builtAt: T("04T05:00:00"), sentAt: T("04T06:00:00") });
    // the mirror wrote the week row's sent_at with the Friday edition's own sent_at
    expect(editionSendState(tue, week(T("04T06:00:00")), [tue, fri])).toBe("fresh");
  });
  it("a previous-image send (week sent_at matches no own sent_at, after the build) makes earlier editions sent", () => {
    const tue = ed("2026-W49-2", { builtAt: T("01T05:00:00") });
    const fri = ed("2026-W49-5", { builtAt: T("04T05:00:00") });
    expect(editionSendState(tue, week(T("04T06:05:00")), [tue, fri])).toBe("sent");
    expect(editionSendState(fri, week(T("04T06:05:00")), [tue, fri])).toBe("sent");
  });
  it("a send the previous image started on the week after the build is uncertain; the mirrored start of an own edition is not", () => {
    const tue = ed("2026-W49-2", { builtAt: T("01T05:00:00"), sendStartedAt: T("01T06:00:00") });
    const fri = ed("2026-W49-5", { builtAt: T("04T05:00:00") });
    expect(editionSendState(fri, week(null, T("04T06:05:00")), [tue, fri])).toBe("uncertain");
    expect(editionSendState(fri, week(null, T("01T06:00:00")), [tue, fri])).toBe("fresh");
  });
  it("a week sent_at from before the edition was built does not count", () => {
    const fri = ed("2026-W49-5", { builtAt: T("04T05:00:00") });
    expect(editionSendState(fri, week(T("04T04:00:00")), [fri])).toBe("fresh");
  });
});

describe("missingEditionState", () => {
  const tue = ed("2026-W49-2", { builtAt: T("01T05:00:00"), sentAt: T("01T06:00:00") });
  it("is sent only after a send by another image once the last edition was built", () => {
    expect(missingEditionState(5, { sentAt: T("04T06:00:00"), sendStartedAt: null }, [tue])).toBe("sent");
  });
  it("is not_built without a week send, with an own mirrored sent_at, or with a send before the last build", () => {
    expect(missingEditionState(5, undefined, [tue])).toBe("not_built");
    expect(missingEditionState(5, { sentAt: null, sendStartedAt: null }, [tue])).toBe("not_built");
    expect(missingEditionState(5, { sentAt: T("01T06:00:00"), sendStartedAt: null }, [tue])).toBe("not_built");
    const lateTue = ed("2026-W49-2", { builtAt: T("01T08:00:00") });
    expect(missingEditionState(5, { sentAt: T("01T06:00:00"), sendStartedAt: null }, [lateTue])).toBe("not_built");
  });
});

describe("legacy weeks", () => {
  it("the week row's markers stand for the week's one implicit edition", () => {
    expect(legacyState(undefined)).toBe("not_built");
    expect(legacyState({ sentAt: null, sendStartedAt: null })).toBe("fresh");
    expect(legacyState({ sentAt: null, sendStartedAt: T("04T06:00:00") })).toBe("uncertain");
    expect(legacyState({ sentAt: T("04T06:00:00"), sendStartedAt: T("04T06:00:00") })).toBe("sent");
  });
});

describe("orphanedEditions", () => {
  const row = ed("2026-W49-5");
  it("counts a Tuesday edition file with no edition rows", () => {
    expect(orphanedEditions("2026-W49", [], ["2026-W49.md", "2026-W49-2.md"])).toBe(1);
  });
  it("is 0 when the week has rows, only a Friday file, or no files", () => {
    expect(orphanedEditions("2026-W49", [row], ["2026-W49-2.md"])).toBe(0);
    expect(orphanedEditions("2026-W49", [], ["2026-W49.md", "2026-W49-5.md"])).toBe(0);
    expect(orphanedEditions("2026-W49", [], [])).toBe(0);
    expect(orphanedEditions("2026-W49", [], ["2026-W48-2.md"])).toBe(0);
  });
  describe("by the week row's sent_at (restore without the file)", () => {
    const o = (sentAt: string | null) => orphanedEditions("2026-W49", [], [], sentAt);
    it("counts a Monday to Thursday send of the same week", () => {
      expect(o("2026-11-30T06:00:00.000Z")).toBe(1); // Monday
      expect(o("2026-12-01T06:00:00.000Z")).toBe(1); // Tuesday
      expect(o("2026-12-03T10:00:00.000Z")).toBe(1); // Thursday
    });
    it("is 0 for a Friday to Sunday send, null, or another week", () => {
      expect(o("2026-12-04T06:00:00.000Z")).toBe(0);
      expect(o("2026-12-06T10:00:00.000Z")).toBe(0);
      expect(o(null)).toBe(0);
      expect(o("2026-12-08T06:00:00.000Z")).toBe(0); // next week's Tuesday
      expect(o("2026-11-26T06:00:00.000Z")).toBe(0); // previous week's Thursday
    });
    it("reads the Warsaw day: Thursday 23:30 UTC is already Friday", () => {
      expect(o("2026-12-03T23:30:00.000Z")).toBe(0);
      expect(o("2026-11-29T23:30:00.000Z")).toBe(1); // Sunday 23:30 UTC = Monday 00:30 Warsaw
    });
    it("is 0 when the week has edition rows", () => {
      expect(orphanedEditions("2026-W49", [row], [], "2026-12-01T06:00:00.000Z")).toBe(0);
    });
  });
});
