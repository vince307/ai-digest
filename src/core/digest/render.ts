import type { DigestEntry } from "../db/digests";
import type { FailingSource } from "../db/source-health";
import { VERDICTS, type Verdict } from "../summarise/schema";
import { blogLabel, oneLine } from "../summarise/input";
import { autoPick } from "./auto-pick";
import { SLOT_WORD, type Slot } from "./edition";
import { isoWeekRange, polishRange, warsawDate } from "./week";

export interface RenderModel {
  week: number;
  buildDate: Date;
  entries: DigestEntry[];
  labels: Map<string, string>;
  sources: FailingSource[];
  /** The edition's slot and the time of the previous edition: only a week with a Tuesday edition renders it. */
  edition?: { slot: Slot; since: Date | null };
}

export interface RenderCounts {
  watch: number;
  skim: number;
  skip: number;
  noTranscript: number;
  unreadable: number;
  posts: number;
  /** Readable posts by verdict; an unreadable post is only in `unreadable`. */
  postWatch: number;
  postSkim: number;
  postSkip: number;
  /** 1 when the week has no readable watch/skim item and one "skip" entry was promoted (see `autoPick`). */
  autoPick: 0 | 1;
}

/** The two owner-facing section titles; the list mail strips them by these exact headings. */
export const NO_TRANSCRIPT_TITLE = "⚠️ Bez transkryptu";
export const SOURCES_FAILING_TITLE = "⚠️ Źródła z błędami";
const UNREADABLE = "streszczenie nieczytelne";
const SUMMARY_FAILED = " — nie udało się streścić";

function linkText(s: string): string {
  return oneLine(s).replace(/[\\[\]]/g, "\\$&");
}

function channel(e: DigestEntry, labels: Map<string, string>): string {
  const raw = labels.get(e.sourceId);
  return raw === undefined ? e.sourceId : raw.replace(/^@/, "");
}

function link(e: DigestEntry): string {
  return `[${linkText(e.title)}](${e.url})`;
}

function minutes(sec: number): string {
  return `${Math.max(1, Math.round(sec / 60))} min`;
}

const PARTIAL = "tylko fragment wpisu";

const POST_VERDICT: Record<Verdict, string> = { watch: "warto przeczytać", skim: "przejrzeć", skip: "pomiń" };

/**
 * One summarised item: the linked title as the heading, a meta line under it, then the body. `short` (the skim
 * verdict) keeps only TL;DR and Dla kogo, so the long Przejrzeć section stays scannable.
 */
function fullEntry(e: DigestEntry, who: string, short: boolean, picked = false): string {
  if (e.summary?.ok !== true) throw new Error("fullEntry needs a valid summary");
  const s = e.summary.summary;
  const isPost = e.section === "post";
  const meta = [
    who,
    e.durationSec == null ? null : minutes(e.durationSec),
    warsawDate(e.publishedAt),
    isPost && !picked ? POST_VERDICT[s.verdict] : null,
    isPost && e.textComplete === false ? PARTIAL : null,
  ]
    .filter((p) => p !== null)
    .join(" · ");
  const lines = [`### ${link(e)}`, metaLine(meta), `**TL;DR** ${oneLine(s.tldr)}`];
  if (!short && s.whats_new.length > 0) lines.push("**Nowe:**", s.whats_new.map((w) => `- ${oneLine(w)}`).join("\n"));
  lines.push(`**Dla kogo:** ${oneLine(s.for_whom)}`);
  if (!short && !isPost && s.highlights.length > 0) {
    lines.push("**Fragmenty:**", s.highlights.map((h) => `- ${h.t} — ${oneLine(h.note)}`).join("\n"));
  }
  return lines.join("\n\n");
}

/** The meta line is plain text; a leading list or heading marker would change its block type, so escape it. */
function metaLine(s: string): string {
  return s.replace(/^([#>+*-]|\d+[.)])/, "\\$1");
}

const POST_COUNT = { watch: "postWatch", skim: "postSkim", skip: "postSkip" } as const;

// DESIGN-GAP: the slot word and the span in the edition header are proposed copy (no design source; owner confirms, change.md).
function headerLine(model: RenderModel): string {
  const ed = model.edition;
  if (ed === undefined) return `# AI Digest — tydzień ${model.week} (${isoWeekRange(model.buildDate)})`;
  const range =
    ed.since === null
      ? isoWeekRange(model.buildDate)
      : polishRange([warsawDate(ed.since.toISOString()), warsawDate(model.buildDate.toISOString())], model.buildDate);
  return `# AI Digest — tydzień ${model.week} · ${SLOT_WORD[ed.slot]} (${range})`;
}

function verdictOf(e: DigestEntry): Verdict {
  if (e.summary?.ok === true) return e.summary.summary.verdict;
  // The column is a hint for an unreadable entry; a word outside the schema never selects a section.
  // No usable hint: the least prominent section (follow-up `verdict-skim-narrowing`), never a promise of reading time.
  return e.verdict !== null && (VERDICTS as readonly string[]).includes(e.verdict) ? e.verdict : "skip";
}

export function renderDigest(model: RenderModel): {
  text: string;
  counts: RenderCounts;
  unreadableIds: { id: string; reason: string }[];
} {
  const counts: RenderCounts = {
    watch: 0,
    skim: 0,
    skip: 0,
    noTranscript: 0,
    unreadable: 0,
    posts: 0,
    postWatch: 0,
    postSkim: 0,
    postSkip: 0,
    autoPick: 0,
  };
  const unreadableIds: { id: string; reason: string }[] = [];
  const groups: Record<Verdict, DigestEntry[]> = { watch: [], skim: [], skip: [] };
  const noTranscript: DigestEntry[] = [];
  const posts: Record<Verdict, DigestEntry[]> = { watch: [], skim: [], skip: [] };
  const postsFailed: DigestEntry[] = [];
  const listed: DigestEntry[] = [];

  const noteUnreadable = (e: DigestEntry) => {
    counts.unreadable++;
    unreadableIds.push({ id: e.id, reason: e.summary !== null && !e.summary.ok ? e.summary.reason : "unreadable" });
  };

  const entries = [...model.entries].sort((a, b) =>
    a.publishedAt === b.publishedAt ? a.id.localeCompare(b.id) : a.publishedAt.localeCompare(b.publishedAt),
  );
  for (const e of entries) {
    if (e.section === "no_transcript") {
      noTranscript.push(e);
      counts.noTranscript++;
      listed.push(e);
    } else if (e.section === "summary") {
      const v = verdictOf(e);
      groups[v].push(e);
      if (e.summary?.ok === true) counts[v]++;
      else noteUnreadable(e);
      listed.push(e);
    } else {
      counts.posts++;
      if (e.summary === null) postsFailed.push(e);
      else {
        const v = verdictOf(e);
        posts[v].push(e);
        if (e.summary.ok) counts[POST_COUNT[v]]++;
        else noteUnreadable(e);
      }
      listed.push(e);
    }
  }

  const pick = autoPick(model.entries);
  if (pick !== null) counts.autoPick = 1;
  const total = counts.watch + counts.skim + counts.skip;
  // A picked video is shown apart, so the line's „pomiń” leaves it out (owner 2026-11-27); `counts.skip` keeps it for
  // the build-digest line. A picked post was never in the video counts.
  const shownSkip = counts.skip - (pick !== null && pick.section === "summary" ? 1 : 0);
  const blocks: string[] = [
    headerLine(model),
    `${total} nowych · ${counts.watch} warto obejrzeć · ${counts.skim} przejrzeć · ${shownSkip} pomiń` +
      (counts.posts > 0 ? ` · blogi: ${counts.posts}` : "") +
      (pick !== null ? " · wybór automatyczny: 1" : ""),
  ];
  if (listed.length === 0) blocks.push("Brak nowych pozycji od poprzedniego digestu.");

  // A rendered item is a full entry (heading + paragraphs) or a one-line list item. A rule goes on every boundary that
  // touches a full entry: a line item right after a full entry's Nowe/Fragmenty list would otherwise join that list.
  type Item = { full: boolean; text: string };
  const join = (items: Item[]) => {
    let acc = items[0]!.text;
    for (let i = 1; i < items.length; i++) {
      const a = items[i - 1]!.full;
      const b = items[i]!.full;
      acc += (a || b ? "\n\n---\n\n" : "\n") + items[i]!.text;
    }
    return acc;
  };
  const section = (title: string, items: Item[]) => {
    if (items.length > 0) blocks.push(`## ${title}`, join(items));
  };
  const line = (e: DigestEntry): Item => {
    const who = channel(e, model.labels);
    const tail = e.summary?.ok === true ? oneLine(e.summary.summary.verdict_reason) : UNREADABLE;
    return { full: false, text: `- ${link(e)} — ${who} · ${tail}` };
  };
  const video = (short: boolean) => (e: DigestEntry): Item =>
    e.summary?.ok === true ? { full: true, text: fullEntry(e, channel(e, model.labels), short) } : line(e);

  const postWho = (e: DigestEntry) => blogLabel(e.sourceId);
  const postLine = (e: DigestEntry): Item => {
    if (e.summary === null) return { full: false, text: `- ${link(e)} — ${postWho(e)}${SUMMARY_FAILED}` };
    if (!e.summary.ok) return { full: false, text: `- ${link(e)} — ${postWho(e)} · ${UNREADABLE}` };
    const partial = e.textComplete === false ? ` · ${PARTIAL}` : "";
    return { full: false, text: `- ${link(e)} — ${postWho(e)} · ${oneLine(e.summary.summary.verdict_reason)}${partial}` };
  };
  const readable = (e: DigestEntry) => e.summary?.ok === true;
  const postFull = (short: boolean) => (e: DigestEntry): Item => ({ full: true, text: fullEntry(e, postWho(e), short) });

  // DESIGN-GAP: the section title and the explanatory line below are proposed copy (no source in the design kit or
  // the plan, § 5); the owner accepts or changes them (change.md, row 2.8).
  if (pick !== null) {
    const who = pick.section === "post" ? postWho(pick) : channel(pick, model.labels);
    blocks.push(
      "## ⭐ Wybór automatyczny",
      "W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano automatycznie jako najlepszą z „Pomiń”.",
      fullEntry(pick, who, false, true),
    );
  }
  section("🎯 Warto obejrzeć", groups.watch.map(video(false)));
  section("👀 Przejrzeć", groups.skim.map(video(true)));
  // Skipped posts join the skipped videos: one place for everything not worth the time.
  section("⏭ Pomiń", [...groups.skip.filter((e) => e !== pick).map(line), ...posts.skip.filter((e) => readable(e) && e !== pick).map(postLine)]);
  section("📝 Blogi", [
    ...posts.watch.filter(readable).map(postFull(false)),
    ...posts.skim.filter(readable).map(postFull(true)),
    ...[...posts.watch, ...posts.skim, ...posts.skip].filter((e) => !readable(e)).map(postLine),
    ...postsFailed.map(postLine),
  ]);
  section(
    NO_TRANSCRIPT_TITLE,
    noTranscript.map((e) => ({ full: false, text: `- ${link(e)}${e.summaryFailed ? SUMMARY_FAILED : ""}` })),
  );

  section(
    SOURCES_FAILING_TITLE,
    model.sources.map((f) => ({
      full: false,
      text:
        `- ${f.kind === "youtube" ? f.source.replace(/^@/, "") : blogLabel(f.source)} (${f.kind === "youtube" ? "YouTube" : "blog"})` +
        ` — ${f.problem === "empty" ? "pusty feed" : "błąd pobierania"} od ${warsawDate(f.since)}`,
    })),
  );

  return { text: `${blocks.join("\n\n")}\n`, counts, unreadableIds };
}
