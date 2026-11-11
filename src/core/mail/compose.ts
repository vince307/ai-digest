import MarkdownIt from "markdown-it";

export class ComposeError extends Error {}

// Raw HTML in third-party text stays escaped; linkify and typographer stay off on purpose.
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

// The summary line written by renderDigest (round-trip tested in compose.test.ts).
const SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m;
const WEEK_LABEL = /-W(\d{2})$/;

const STYLE =
  "body{font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;line-height:1.5;color:#1a1a1a;max-width:42rem;margin:0 auto;padding:1rem}" +
  "h1{font-size:1.4rem}h2{font-size:1.15rem;margin-top:1.6rem}h3{font-size:1rem}a{color:#0b57d0}";

export function composeDigestMail(input: { week: string; markdown: string }): {
  subject: string;
  text: string;
  html: string;
} {
  const label = WEEK_LABEL.exec(input.week);
  const count = SUMMARY_LINE.exec(input.markdown);
  if (label === null) throw new ComposeError(`week ${input.week}: not a week label`);
  if (count === null) throw new ComposeError(`week ${input.week}: no summary line in the digest file`);
  const html =
    `<!doctype html>\n<html lang="pl"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<style>${STYLE}</style></head><body>\n${md.render(input.markdown)}</body></html>\n`;
  return {
    subject: `AI Digest W${label[1]} — ${count[1]} warto obejrzeć`,
    text: input.markdown,
    html,
  };
}
