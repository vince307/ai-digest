import MarkdownIt from "markdown-it";
import { withSource } from "../../lib/share-text";
import { htmlShell } from "./compose";

// Its own instance: raw HTML stays escaped, and markdown-it refuses javascript: links by itself.
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

const INLINE: Record<string, string> = {
  h1: "font-size:22px;line-height:1.3;margin:0 0 10px",
  h2: "font-size:18px;line-height:1.3;margin:24px 0 8px",
  h3: "font-size:16px;line-height:1.35;margin:16px 0 6px",
  p: "margin:0 0 10px",
  ul: "margin:0 0 10px;padding-left:20px",
  ol: "margin:0 0 10px;padding-left:20px",
  li: "margin:0 0 4px",
  blockquote: "margin:0 0 10px;padding-left:12px;border-left:3px solid #e3e3e3;color:#6b6b6b",
  hr: "border:0;border-top:1px solid #ececec;margin:20px 0",
  a: "color:#0b57d0;text-decoration:none",
};
md.core.ruler.push("share_inline_styles", (state) => {
  for (const t of state.tokens) {
    if ((t.nesting === 1 || t.type === "hr") && INLINE[t.tag] !== undefined) t.attrSet("style", INLINE[t.tag]!);
    for (const c of t.children ?? []) if (c.type === "link_open") c.attrSet("style", INLINE.a!);
  }
});

const EYEBROW = { en: "AI Digest · team note", pl: "AI Digest · notatka dla zespołu" } as const; // DESIGN-GAP 15: the eyebrow copy is the run's proposal (change.md row 15)

/** The team note as a mail: the edited Markdown plus the code-made source line; the subject is one line. */
export function composeShareMail(input: {
  subject: string;
  markdown: string;
  language: "en" | "pl";
  source: { title: string; url: string };
}): { subject: string; text: string; html: string } {
  const full = withSource(input.markdown, input.source, input.language);
  const eyebrow = `<p style="margin:0 0 16px;color:#6b6b6b;font-size:13px">${EYEBROW[input.language]}</p>\n`;
  return {
    subject: input.subject.replace(/[\r\n]+/g, " ").trim(),
    text: full,
    html: htmlShell(eyebrow + md.render(full)),
  };
}
