import { describe, expect, it } from "vitest";
import { loadPrompt, POST_PROMPT_PATH, PROMPT_PATH } from "../summarise/input";
import { SUMMARY_MODEL } from "../summarise/agent";
import { imagePrompt } from "./defaults";
import { DEFAULT_MODEL, isSummaryModel, SUMMARY_MODELS } from "./models";

describe("image defaults", () => {
  it("returns the exact bytes and the same hash as loadPrompt, per kind", () => {
    expect(imagePrompt("summarise")).toEqual(loadPrompt(PROMPT_PATH));
    expect(imagePrompt("summarise-post")).toEqual(loadPrompt(POST_PROMPT_PATH));
  });
});

describe("models", () => {
  it("the closed list holds the pinned default and exactly the two ids", () => {
    expect(DEFAULT_MODEL).toBe(SUMMARY_MODEL);
    expect([...SUMMARY_MODELS]).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(isSummaryModel("claude-opus-5-5")).toBe(true);
    expect(isSummaryModel("gpt-5")).toBe(false);
    expect(isSummaryModel("")).toBe(false);
  });
});
