import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";

const positiveInt = z.number().int().positive();

const schema = z
  .strictObject({
    youtube: z
      .array(z.strictObject({ handle: z.string().regex(/^@[A-Za-z0-9._-]+$/) }))
      .min(1),
    blogs: z.array(z.strictObject({ url: z.url() })).default([]),
    filters: z.strictObject({
      min_duration_sec: positiveInt,
      max_age_days: positiveInt,
    }),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.youtube.forEach((entry, index) => {
      if (seen.has(entry.handle)) {
        ctx.addIssue({
          code: "custom",
          path: ["youtube", index, "handle"],
          message: `duplicate handle ${entry.handle}`,
        });
      }
      seen.add(entry.handle);
    });
  });

export type Sources = z.infer<typeof schema>;

/** Loads and validates sources.yaml; errors name the offending field path. */
export function loadSources(path: string): Sources {
  const parsed = schema.safeParse(parse(readFileSync(path, "utf8")));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid ${path}: ${details}`);
  }
  return parsed.data;
}
