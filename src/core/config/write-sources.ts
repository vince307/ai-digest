import { isSeq, parseDocument } from "yaml";
import { parseSources } from "./sources";

export type SourceEntry = { kind: "youtube"; handle: string } | { kind: "blog"; url: string };

/** Appends one entry keeping comments and key order; throws if the result would not pass `parseSources`. */
export function addSourceEntry(text: string, entry: SourceEntry, label: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new Error(`Invalid ${label}: ${doc.errors.map((e) => e.message).join("; ")}`);
  }
  if (entry.kind === "youtube") {
    doc.addIn(["youtube"], doc.createNode({ handle: entry.handle }));
  } else if (isSeq(doc.get("blogs"))) {
    doc.addIn(["blogs"], doc.createNode({ url: entry.url }));
  } else {
    doc.setIn(["blogs"], doc.createNode([{ url: entry.url }]));
  }
  const result = doc.toString();
  parseSources(result, label);
  return result;
}
