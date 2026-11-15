import { join } from "node:path";
import { loadSources } from "../config/sources";
import { classifyPost, classifyVideo, validateSummary, type ItemClass } from "../db/digests";
import { createItemBrowseStore, type BrowseRow } from "../db/item-browse";
import { engineMigrationsDir } from "../db/open";
import { createPostTextStore } from "../db/post-texts";
import { readOnlyHandle, withReadPass, type OpenFailure, type ReadOnlyDeps } from "../db/read-only";
import { createSummaryStore } from "../db/summaries";
import { createTranscriptStore, NO_CAPTIONS_WINDOW_MS } from "../db/transcripts";
import { engineDbPath } from "../paths";
import { portalLog, type LogDeps } from "../portal/log";
import { blogLabel } from "../summarise/blog-label";
import { channelLabels, labelFor } from "../summarise/channel-label";
import type { Summary } from "../summarise/schema";
import { engineRoot } from "./engine-root";
import { itemIdFromParam, PAGE_SIZE, TAG_OPTIONS, type ItemQuery } from "./item-query";
import { itemVerdict, type ItemVerdict } from "./verdict";

export type ItemState = "ready" | "no_transcript" | "summary_failed" | "waiting" | "invalid";

export interface ItemView {
  id: string;
  title: string;
  url: string;
  kind: "video" | "post";
  /**
   * Display label: the handle, „Usunięte źródło” for a channel the handle cache no longer knows (the raw id when the
   * cache is missing or empty), or the blog host.
   */
  source: string;
  /** The `source` filter value: the handle (or raw channel id) of a video, the feed URL of a post. */
  sourceKey: string;
  publishedAt: string;
  durationSec: number | null;
  /** The digest week that claimed the item, or null. */
  week: string | null;
  state: ItemState;
  verdict: ItemVerdict;
  tags: string[];
  /** The one-line takeaway of a ready item, else null. */
  tldr: string | null;
  /** A post whose stored text is a fragment. */
  partial: boolean;
}

export interface ItemDetail extends ItemView {
  summary: Summary | null;
  invalidReason: string | null;
  failureReason: string | null;
  transcriptStatus: string | null;
  text: { kind: "transcript" | "post"; text: string; complete: boolean } | null;
}

export interface ItemListOk {
  state: "ok";
  rows: ItemView[];
  total: number;
  page: number;
  pages: number;
  /** Claimed weeks, newest first, with their item counts (unfiltered). */
  weeks: { week: string; count: number }[];
  sources: { value: string; label: string }[];
  tags: string[];
  empty: "none" | "no_items" | "no_match";
}

type Failed = { state: "busy" } | { state: "unavailable"; reason: string };
export type ItemListResult = ItemListOk | Failed;
export type ItemResult = { state: "ok"; item: ItemDetail } | { state: "not_found" } | Failed;

export interface ItemsDeps extends ReadOnlyDeps {
  log?: LogDeps;
}

function report(state: "busy" | "unavailable", reason: string, deps: ItemsDeps): void {
  portalLog(`engine_db=${state} code=${reason}`, {}, deps.log);
}

const classify = (r: BrowseRow): ItemClass => (r.kind === "video" ? classifyVideo(r) : classifyPost({ ...r, hasText: r.hasText }));

function stateOf(c: ItemClass): ItemState {
  if (c.kind === "held") return "waiting";
  if (c.kind === "invalid") return "invalid";
  return c.cause === "summary" ? "ready" : c.cause === "transcript" ? "no_transcript" : "summary_failed";
}

interface Built {
  view: ItemView;
  cls: ItemClass;
  summary: Summary | null;
}

/**
 * The label of a video whose channel id is unknown to a non-empty handle cache (`channels.json`). The cache is never
 * pruned, so a channel removed from `sources.yaml` keeps its handle: the label marks a channel the cache never saw.
 * A row keyed by a `sources.yaml` handle (written before `source_id` became the channel id, bbbcf92) keeps the handle.
 */
export const REMOVED_SOURCE_LABEL = "Usunięte źródło";

/**
 * The display label of a video's channel. An empty map means a missing or corrupt `channels.json`: the raw id stays,
 * so that not every video is shown as removed. `labelFor` (shared with the engine) is not changed.
 */
function videoLabel(labels: Map<string, string>, handles: ReadonlySet<string>, channelId: string): string {
  if (labels.size === 0 || labels.has(channelId) || handles.has(channelId)) return labelFor(labels, channelId);
  return REMOVED_SOURCE_LABEL;
}

function build(r: BrowseRow, labels: Map<string, string>, handles: ReadonlySet<string>): Built {
  const cls = classify(r);
  const parsed = r.json == null ? null : validateSummary(r.json);
  const summary = cls.kind === "ready" && cls.cause === "summary" && parsed?.ok ? parsed.summary : null;
  const sourceKey = r.kind === "video" ? labelFor(labels, r.sourceId) : r.sourceId;
  return {
    cls,
    summary,
    view: {
      id: r.id,
      title: r.title,
      url: r.url,
      kind: r.kind,
      source: r.kind === "video" ? videoLabel(labels, handles, r.sourceId) : blogLabel(r.sourceId),
      sourceKey,
      publishedAt: r.publishedAt,
      durationSec: r.durationSec,
      week: r.week,
      state: stateOf(cls),
      verdict: itemVerdict(cls, summary ?? undefined),
      tags: summary?.tags ?? [],
      tldr: summary?.tldr ?? null,
      partial: r.kind === "post" && r.textComplete === 0,
    },
  };
}

const fold = (s: string): string => s.toLocaleLowerCase("pl");

/** The text a search looks in: the title and the validated summary fields; never a transcript or a post text. */
function haystack(b: Built): string {
  const s = b.summary;
  const parts = [b.view.title];
  if (s) parts.push(s.tldr, ...s.whats_new, s.for_whom, s.verdict_reason, ...s.highlights.map((h) => h.note), ...s.tags);
  return fold(parts.join("\n"));
}

function compare(a: ItemView, b: ItemView): number {
  if (a.week !== b.week) {
    if (a.week === null) return -1;
    if (b.week === null) return 1;
    return a.week < b.week ? 1 : -1;
  }
  if (a.publishedAt !== b.publishedAt) return a.publishedAt < b.publishedAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

const cutoffOf = (now: Date): string => new Date(now.getTime() - NO_CAPTIONS_WINDOW_MS).toISOString();

function openPass<T>(
  env: Record<string, string | undefined>,
  deps: ItemsDeps,
  fn: (db: Parameters<typeof createItemBrowseStore>[0], root: string) => T,
): { ok: true; value: T } | { ok: false; failed: Failed } {
  const root = engineRoot(env);
  if (root === null) return { ok: false, failed: { state: "unavailable", reason: "not_configured" } };
  const fail = (f: OpenFailure): Failed => {
    report(f.state, f.code, deps);
    return f.state === "busy" ? { state: "busy" } : { state: "unavailable", reason: f.code };
  };
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env, ...deps });
  if (!handle.ok) return { ok: false, failed: fail(handle) };
  const pass = withReadPass(handle, (db) => fn(db, root), { log: deps.log });
  if (!pass.ok) return { ok: false, failed: fail(pass) };
  return pass;
}

function yamlSources(root: string, deps: ItemsDeps): { value: string; label: string; channel: boolean }[] {
  try {
    const y = loadSources(join(root, "sources.yaml"));
    return [
      ...y.youtube.map((c) => ({ value: c.handle, label: c.handle, channel: true })),
      ...y.blogs.map((b) => ({ value: b.url, label: blogLabel(b.url), channel: false })),
    ];
  } catch (e) {
    const { code, syscall } = (e ?? {}) as { code?: unknown; syscall?: unknown };
    const word = typeof syscall === "string" && typeof code === "string" && /^[A-Z][A-Z0-9_]{0,40}$/.test(code) ? code : "invalid";
    portalLog(`sources=${word}`, {}, deps.log);
    return [];
  }
}

const yamlHandles = (yaml: { value: string; channel: boolean }[]): Set<string> =>
  new Set(yaml.filter((s) => s.channel).map((s) => s.value));

/**
 * Everything the list page renders, from the engine's own store calls and classifiers in one synchronous read pass
 * over a read-only handle. Never throws.
 */
export function readItemList(env: Record<string, string | undefined>, query: ItemQuery, now: Date, deps: ItemsDeps = {}): ItemListResult {
  const r = openPass(env, deps, (db, root) => {
    const store = createItemBrowseStore(db);
    const labels = channelLabels(join(root, "data", "channels.json"));
    const yaml = yamlSources(root, deps);
    const handles = yamlHandles(yaml);
    const built = store.rows(cutoffOf(now)).map((row) => build(row, labels, handles));
    const sources = yaml.map(({ value, label }) => ({ value, label }));
    for (const b of built) {
      if (!sources.some((s) => s.value === b.view.sourceKey)) sources.push({ value: b.view.sourceKey, label: b.view.source });
    }
    const counts = new Map<string, number>();
    for (const b of built) for (const t of b.view.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    const tags = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TAG_OPTIONS).map(([t]) => t);
    if (query.tag !== null && !tags.includes(query.tag)) tags.push(query.tag);
    const needle = query.q === "" ? null : fold(query.q);
    const matching = built
      .filter((b) => query.source === null || b.view.sourceKey === query.source)
      .filter((b) => query.verdict === null || b.view.verdict === query.verdict)
      .filter((b) => query.week === null || (query.week === "none" ? b.view.week === null : b.view.week === query.week))
      .filter((b) => query.tag === null || b.view.tags.includes(query.tag))
      .filter((b) => needle === null || haystack(b).includes(needle))
      .map((b) => b.view)
      .sort(compare);
    const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
    const page = Math.min(query.page, pages);
    const ok: ItemListOk = {
      state: "ok",
      rows: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      total: matching.length,
      page,
      pages,
      weeks: store.weeks(),
      sources,
      tags,
      empty: matching.length > 0 ? "none" : built.length === 0 ? "no_items" : "no_match",
    };
    return ok;
  });
  return r.ok ? r.value : r.failed;
}

/** One accepted item with its summary and stored text; `not_found` for an unknown, malformed or non-accepted id. */
export function readItem(env: Record<string, string | undefined>, rawId: string, now: Date, deps: ItemsDeps = {}): ItemResult {
  const id = itemIdFromParam(rawId);
  if (id === null) return { state: "not_found" };
  const r = openPass(env, deps, (db, root): ItemResult => {
    const row = createItemBrowseStore(db).row(id, cutoffOf(now));
    if (!row) return { state: "not_found" };
    const b = build(row, channelLabels(join(root, "data", "channels.json")), yamlHandles(yamlSources(root, deps)));
    const failure = b.view.state === "summary_failed" ? createSummaryStore(db).failure(id) : undefined;
    let text: ItemDetail["text"] = null;
    if (row.kind === "video") {
      const t = row.tStatus === "ok" ? createTranscriptStore(db).get(id) : undefined;
      if (t?.text != null) text = { kind: "transcript", text: t.text, complete: true };
    } else {
      const p = createPostTextStore(db).get(id);
      if (p) text = { kind: "post", text: p.text, complete: p.complete };
    }
    return {
      state: "ok",
      item: {
        ...b.view,
        summary: b.summary,
        invalidReason: b.cls.kind === "invalid" ? b.cls.reason : null,
        failureReason: failure?.reason ?? null,
        transcriptStatus: row.tStatus,
        text,
      },
    };
  });
  return r.ok ? r.value : r.failed;
}

/** Whether an accepted item has this id: `unknown` whenever the database cannot answer (never `no`). One pass, no text read. */
export function itemExists(env: Record<string, string | undefined>, rawId: string, now: Date, deps: ItemsDeps = {}): "yes" | "no" | "unknown" {
  const id = itemIdFromParam(rawId);
  if (id === null) return "no";
  try {
    const r = openPass(env, deps, (db) => createItemBrowseStore(db).row(id, cutoffOf(now)) !== undefined);
    return !r.ok ? "unknown" : r.value ? "yes" : "no";
  } catch (e) {
    // The proxy's guard: whatever breaks, the answer is "unknown", never a 404 or a crash.
    portalLog("engine_db=error", { error: e }, deps.log);
    return "unknown";
  }
}
