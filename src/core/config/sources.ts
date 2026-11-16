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
      const key = entry.handle.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["youtube", index, "handle"],
          message: `duplicate handle ${entry.handle}`,
        });
      }
      seen.add(key);
    });
    const seenBlogs = new Set<string>();
    value.blogs.forEach((entry, index) => {
      const key = normalizeBlogUrl(entry.url);
      if (seenBlogs.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["blogs", index, "url"],
          message: `duplicate blog ${entry.url}`,
        });
      }
      seenBlogs.add(key);
    });
  });

export type Sources = z.infer<typeof schema>;

/** Loads and validates sources.yaml; errors name the offending field path. */
export function loadSources(path: string): Sources {
  return parseSources(readFileSync(path, "utf8"), path);
}

/**
 * The fixed word for a `loadSources` failure: a system-call failure's well-formed code (`ENOENT`), else `invalid`
 * (a yaml parser error has a code of its own, `MISSING_CHAR`, and a schema error none). Never the message or the path.
 */
export function sourcesFailureWord(e: unknown): string {
  const { code, syscall } = (e ?? {}) as { code?: unknown; syscall?: unknown };
  return typeof syscall === "string" && typeof code === "string" && /^[A-Z][A-Z0-9_]{0,40}$/.test(code) ? code : "invalid";
}

export function parseSources(text: string, label: string): Sources {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    // A syntax error must name the file like a schema error does.
    throw new Error(`Invalid ${label}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid ${label}: ${details}`);
  }
  return parsed.data;
}

/** Key for blog duplicate detection: ignores scheme, case of host, one leading `www.`, trailing slash and fragment. */
export function normalizeBlogUrl(url: string): string {
  if (!URL.canParse(url)) return url;
  const u = new URL(url);
  const host = u.host.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.replace(/\/+$/, "");
  return `${host}${path}${u.search}`;
}
