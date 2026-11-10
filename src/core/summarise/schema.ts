import { z } from "zod";

export const VERDICTS = ["watch", "skim", "skip"] as const;

/** Single source for validating the model output and for the SDK's JSON schema (FR-005). */
export const summarySchema = z.object({
  tldr: z.string().min(1),
  whats_new: z.array(z.string().min(1)).max(6),
  for_whom: z.string().min(1),
  verdict: z.enum(VERDICTS),
  verdict_reason: z.string().min(1),
  highlights: z
    .array(z.object({ t: z.string().regex(/^(\d+:)?\d{2}:\d{2}$/), note: z.string().min(1) }))
    .max(5),
  tags: z.array(z.string().min(1)).max(8),
});

export type Summary = z.infer<typeof summarySchema>;
export type Verdict = Summary["verdict"];
