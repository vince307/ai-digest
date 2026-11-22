import { describe, expect, it } from "vitest";
import { groupDigits } from "./group-digits";

const NBSP = " ";

describe("groupDigits", () => {
  it.each([
    [0, "0"],
    [449, "449"],
    [1000, "1000"],
    [9999, "9999"],
    [10000, `10${NBSP}000`],
    [32000, `32${NBSP}000`],
    [123456, `123${NBSP}456`],
    [1000000, `1${NBSP}000${NBSP}000`],
  ])("%d -> %s", (n, expected) => {
    expect(groupDigits(n)).toBe(expected);
  });
});
