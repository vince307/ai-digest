import MarkdownIt from "markdown-it";

// Client-safe: no `src/core` import. Raw HTML stays text (and is escaped below).
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

type Token = ReturnType<typeof md.parse>[number];

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inline(children: Token[] | null): string {
  const stack: string[] = [""];
  const hrefs: string[] = [];
  const add = (s: string) => {
    stack[stack.length - 1] += s;
  };
  for (const t of children ?? []) {
    switch (t.type) {
      case "text":
        add(escape(t.content));
        break;
      case "code_inline":
        add(`\`${escape(t.content)}\``);
        break;
      case "softbreak":
      case "hardbreak":
        add("\n");
        break;
      case "strong_open":
        add("*");
        break;
      case "strong_close":
        add("*");
        break;
      case "em_open":
      case "em_close":
        add("_");
        break;
      case "s_open":
      case "s_close":
        add("~");
        break;
      case "link_open":
        hrefs.push(String(t.attrGet("href") ?? ""));
        stack.push("");
        break;
      case "link_close": {
        const label = stack.pop() ?? "";
        const href = hrefs.pop() ?? "";
        add(
          /^https?:\/\//i.test(href) ? `<${escape(href).replace(/\|/g, "%7C")}|${label.replace(/\|/g, "¦")}>` : label,
        );
        break;
      }
      case "image":
        add(inline(t.children));
        break;
      default:
        add(escape(t.content));
    }
  }
  return stack.join("");
}

/** Renders tokens[from..) until the close token that balances the open one at `from - 1` (or the end). */
function blocks(tokens: Token[], from: number, until: number): { text: string; next: number } {
  const out: string[] = [];
  let i = from;
  const closeOf = (open: number): number => {
    let depth = 0;
    for (let j = open; j < tokens.length; j++) {
      depth += tokens[j]!.nesting;
      if (depth === 0) return j;
    }
    return tokens.length - 1;
  };
  while (i < until) {
    const t = tokens[i]!;
    switch (t.type) {
      case "heading_open":
        out.push(`*${inline(tokens[i + 1]!.children)}*`);
        i = closeOf(i) + 1;
        break;
      case "paragraph_open":
        out.push(inline(tokens[i + 1]!.children));
        i = closeOf(i) + 1;
        break;
      case "fence":
      case "code_block":
        out.push(`\`\`\`\n${escape(t.content.replace(/\n$/, ""))}\n\`\`\``);
        i++;
        break;
      case "hr":
        out.push("—");
        i++;
        break;
      case "blockquote_open": {
        const end = closeOf(i);
        out.push(
          blocks(tokens, i + 1, end)
            .text.split("\n")
            .map((l) => `> ${l}`)
            .join("\n"),
        );
        i = end + 1;
        break;
      }
      case "bullet_list_open":
      case "ordered_list_open": {
        const end = closeOf(i);
        const ordered = t.type === "ordered_list_open";
        let n = Number(t.attrGet("start") ?? 1);
        const items: string[] = [];
        let j = i + 1;
        while (j < end) {
          const itemEnd = closeOf(j);
          const body = blocks(tokens, j + 1, itemEnd).text.replace(/\n/g, "\n  ");
          items.push(`${ordered ? `${n++}.` : "•"} ${body}`);
          j = itemEnd + 1;
        }
        out.push(items.join("\n"));
        i = end + 1;
        break;
      }
      default:
        i++;
    }
  }
  return { text: out.filter((s) => s !== "").join("\n\n"), next: i };
}

/** Text export for Slack mrkdwn only: sends nothing, and `&`, `<`, `>` are escaped so a mention or `<!channel>` is inert. */
export function copyForSlack(markdown: string): string {
  const tokens = md.parse(markdown, {});
  return blocks(tokens, 0, tokens.length).text;
}
