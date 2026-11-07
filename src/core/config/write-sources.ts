import { type Document, isSeq, parseDocument, Scalar, visit } from "yaml";
import { parseSources } from "./sources";

export type SourceEntry = { kind: "youtube"; handle: string } | { kind: "blog"; url: string };

/** Builds a node whose value scalars are double-quoted, matching the hand-written file. */
function quotedNode(doc: Document, value: unknown) {
  const node = doc.createNode(value);
  visit(node, {
    Scalar(key, scalar) {
      if (key === "value") scalar.type = Scalar.QUOTE_DOUBLE;
    },
  });
  return node;
}

/** Appends one entry keeping comments and key order; throws if the result would not pass `parseSources`. */
export function addSourceEntry(text: string, entry: SourceEntry, label: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new Error(`Invalid ${label}: ${doc.errors.map((e) => e.message).join("; ")}`);
  }
  if (entry.kind === "youtube") {
    doc.addIn(["youtube"], quotedNode(doc, { handle: entry.handle }));
  } else if (isSeq(doc.get("blogs"))) {
    doc.addIn(["blogs"], quotedNode(doc, { url: entry.url }));
  } else {
    doc.setIn(["blogs"], quotedNode(doc, [{ url: entry.url }]));
  }
  const result = doc.toString();
  parseSources(result, label);
  return result;
}
