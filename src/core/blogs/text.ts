import { parseHTML } from "linkedom";

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
const BLOCK = new Set([
  "P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "UL", "OL", "PRE", "BLOCKQUOTE", "TABLE", "TR", "SECTION", "ARTICLE",
  "FIGURE", "HR", "DL",
]);
const MIN_COMPLETE_CHARS = 500;
const TRUNCATION_TAIL = /(?:read more|continue reading|…|\.\.\.)[\s\p{P}]*$/iu;

interface DomNode {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: Iterable<DomNode>;
}

/** HTML to plain text: block elements become blank-line breaks, `br` and `li` single breaks, scripts and styles vanish. */
export function htmlToText(html: string): string {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  let out = "";
  const walk = (node: DomNode): void => {
    if (node.nodeType === 3) {
      out += node.textContent ?? "";
      return;
    }
    if (node.nodeType !== 1 || SKIP.has(node.nodeName)) return;
    const name = node.nodeName;
    if (name === "BR") {
      out += "\n";
      return;
    }
    if (name === "LI") out += "\n";
    const block = BLOCK.has(name);
    if (block) out += "\n\n";
    for (const child of node.childNodes) walk(child);
    if (block) out += "\n\n";
  };
  walk(document.body as unknown as DomNode);
  return out
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** True when the text ends with a "read more" style tail. */
export function hasTruncationMarker(text: string): boolean {
  return TRUNCATION_TAIL.test(text.trimEnd());
}

/** Feed text worth a page fetch: no body, under 500 characters, or a truncation tail. */
export function isIncompleteFeedText(text: string | null): boolean {
  return text === null || text.length < MIN_COMPLETE_CHARS || hasTruncationMarker(text);
}
