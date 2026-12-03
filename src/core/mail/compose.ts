import MarkdownIt from "markdown-it";
import { SLOT_WORD, type Slot } from "../digest/edition";

export class ComposeError extends Error {}

// Raw HTML in third-party text stays escaped; linkify and typographer stay off on purpose.
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

// The summary line written by renderDigest (round-trip tested in compose.test.ts).
const SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m;
// The optional automatic-pick suffix of the same line, anchored to it (a bare suffix pattern could match a model-written
// reason at the end of a „Pomiń” line). SUMMARY_LINE above stays the previous image's prefix.
const PICK_SUFFIX = /^\d+ nowych · \d+ warto obejrzeć · [^\n]* · wybór automatyczny: (\d+)$/m;
const WEEK_LABEL = /-W(\d{2})$/;

const FONT = "-apple-system,Segoe UI,Helvetica,Arial,sans-serif";
// Kept for clients that honour a head style block; Gmail drops body rules, so the layout below is inline.
const STYLE = `body{margin:0;padding:0;background:#ffffff}`;
const WRAP = `max-width:640px;margin:0 auto;padding:16px;font-family:${FONT};font-size:15px;line-height:1.5;color:#1a1a1a`;
const INLINE: Record<string, string> = {
  h1: "font-size:22px;line-height:1.3;margin:0 0 6px",
  h2: "font-size:18px;line-height:1.3;margin:32px 0 12px;padding-top:12px;border-top:2px solid #e3e3e3",
  h3: "font-size:16px;line-height:1.35;margin:0 0 2px",
  p: "margin:0 0 10px",
  ul: "margin:0 0 10px;padding-left:20px",
  li: "margin:0 0 4px",
  hr: "border:0;border-top:1px solid #ececec;margin:20px 0",
  a: "color:#0b57d0;text-decoration:none",
};
// The paragraph right under an item heading is its meta line (channel · length · date).
const META = "margin:0 0 10px;color:#6b6b6b;font-size:13px";

md.core.ruler.push("inline_styles", (state) => {
  const tokens = state.tokens;
  tokens.forEach((t, i) => {
    const prev = tokens[i - 1];
    if (t.type === "paragraph_open" && prev?.type === "heading_close" && prev.tag === "h3") t.attrSet("style", META);
    else if ((t.nesting === 1 || t.type === "hr") && INLINE[t.tag] !== undefined) t.attrSet("style", INLINE[t.tag]!);
    for (const c of t.children ?? []) if (c.type === "link_open") c.attrSet("style", INLINE.a!);
  });
});

/** The 640 px inline-style HTML shell shared by every mail (Gmail drops `body` rules). */
export function htmlShell(bodyHtml: string): string {
  return (
    `<!doctype html>\n<html lang="pl"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<style>${STYLE}</style></head><body>\n<div style="${WRAP}">\n${bodyHtml}</div>\n</body></html>\n`
  );
}

// DESIGN-GAP: the subject's slot word is proposed copy (FR-020 names no subject); the owner confirms (change.md).
export function composeDigestMail(input: { week: string; slot?: Slot; markdown: string; footer?: { text: string; html: string } }): {
  subject: string;
  text: string;
  html: string;
} {
  const label = WEEK_LABEL.exec(input.week);
  const count = SUMMARY_LINE.exec(input.markdown);
  if (label === null) throw new ComposeError(`week ${input.week}: not a week label`);
  if (count === null) throw new ComposeError(`week ${input.week}: no summary line in the digest file`);
  const html = htmlShell(md.render(input.markdown) + (input.footer ? input.footer.html : ""));
  const picked = PICK_SUFFIX.exec(input.markdown)?.[1] === "1";
  return {
    subject: `AI Digest W${label[1]}${input.slot === undefined ? "" : ` · ${SLOT_WORD[input.slot]}`} — ${count[1]} warto obejrzeć` + (picked ? ", 1 wybór automatyczny" : ""),
    text: input.footer ? `${input.markdown}\n\n${input.footer.text}` : input.markdown,
    html,
  };
}
