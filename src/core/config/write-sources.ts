import { type Document, isMap, isSeq, parseDocument, Scalar, visit } from "yaml";
import { normalizeBlogUrl, parseSources } from "./sources";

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
  const doc = parseChecked(text, label);
  if (entry.kind === "youtube") {
    doc.addIn(["youtube"], quotedNode(doc, { handle: entry.handle }));
  } else if (isSeq(doc.get("blogs"))) {
    doc.addIn(["blogs"], quotedNode(doc, { url: entry.url }));
  } else {
    doc.setIn(["blogs"], quotedNode(doc, [{ url: entry.url }]));
  }
  const result = doc.toString();
  try {
    parseSources(result, label);
  } catch (e) {
    throw new SourceEditError(e instanceof Error ? e.message : String(e), "invalid_entry");
  }
  return result;
}

export type SourceEditCode = "not_listed" | "last_channel" | "invalid" | "invalid_entry";

/** An edit that could not be applied; `code` separates a bad request from a broken file. */
export class SourceEditError extends Error {
  constructor(
    message: string,
    readonly code: SourceEditCode,
  ) {
    super(message);
    this.name = "SourceEditError";
  }
}

export type RemoveMatch = { kind: "youtube"; handle: string } | { kind: "blog"; url: string };

function parseChecked(text: string, label: string): Document {
  const doc = parseDocument(text);
  if (doc.errors.length > 0) {
    throw new SourceEditError(`Invalid ${label}: ${doc.errors.map((e) => e.message).join("; ")}`, "invalid");
  }
  return doc;
}

/** Removes one entry keeping comments and order; refuses an absent entry and the last channel. */
export function removeSourceEntry(text: string, match: RemoveMatch, label: string): string {
  const doc = parseChecked(text, label);
  const section = match.kind === "youtube" ? "youtube" : "blogs";
  const seq = doc.get(section);
  if (!isSeq(seq)) throw new SourceEditError(`${section} is not listed in ${label}`, "not_listed");
  const wanted = match.kind === "youtube" ? match.handle.toLowerCase() : normalizeBlogUrl(match.url);
  const field = match.kind === "youtube" ? "handle" : "url";
  const index = seq.items.findIndex((item) => {
    const value = isMap(item) ? item.get(field) : undefined;
    if (typeof value !== "string") return false;
    return match.kind === "youtube" ? value.toLowerCase() === wanted : normalizeBlogUrl(value) === wanted;
  });
  if (index < 0) throw new SourceEditError(`not listed in ${label}`, "not_listed");
  if (match.kind === "youtube" && seq.items.length === 1) {
    throw new SourceEditError("the last channel cannot be removed", "last_channel");
  }
  doc.deleteIn([section, index]);
  const result = doc.toString();
  try {
    parseSources(result, label);
  } catch (e) {
    throw new SourceEditError(e instanceof Error ? e.message : String(e), "invalid");
  }
  return result;
}

/** Sets the two filter values in place (comments, order and every other key kept); throws if the result would not pass `parseSources`. */
export function setFiltersEntry(text: string, filters: { minDurationSec: number; maxAgeDays: number }, label: string): string {
  const doc = parseChecked(text, label);
  doc.setIn(["filters", "min_duration_sec"], filters.minDurationSec);
  doc.setIn(["filters", "max_age_days"], filters.maxAgeDays);
  const result = doc.toString();
  try {
    parseSources(result, label);
  } catch (e) {
    throw new SourceEditError(e instanceof Error ? e.message : String(e), "invalid");
  }
  return result;
}
