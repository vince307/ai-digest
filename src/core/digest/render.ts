import type { DigestEntry } from "../db/digests";
import type { Verdict } from "../summarise/schema";
import { blogLabel } from "../summarise/input";
import { polishRange, warsawDate } from "./week";

export interface RenderModel {
  week: number;
  buildDate: Date;
  entries: DigestEntry[];
  labels: Map<string, string>;
}

export interface RenderCounts {
  watch: number;
  skim: number;
  skip: number;
  noTranscript: number;
  unreadable: number;
  posts: number;
}

const UNREADABLE = "streszczenie nieczytelne";
const SUMMARY_FAILED = " — nie udało się streścić";

/** Third-party text on one line; link text cannot break the Markdown link. */
function oneLine(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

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

const PARTIAL = " · tylko fragment wpisu";

function fullEntry(e: DigestEntry, who: string): string {
  if (e.summary?.ok !== true) throw new Error("fullEntry needs a valid summary");
  const s = e.summary.summary;
  const head = [who, e.durationSec == null ? null : minutes(e.durationSec), warsawDate(e.publishedAt)]
    .filter((p) => p !== null)
    .join(" · ");
  const isPost = e.section === "post";
  const lines = [`### ${link(e)} — ${head}${isPost && e.textComplete === false ? PARTIAL : ""}`, `TL;DR ${oneLine(s.tldr)}`];
  if (s.whats_new.length > 0) lines.push(`**Nowe:** ${s.whats_new.map(oneLine).join("; ")}`);
  lines.push(`**Dla kogo:** ${oneLine(s.for_whom)}`);
  if (!isPost && s.highlights.length > 0) {
    lines.push(`**Fragmenty:** ${s.highlights.map((h) => `${h.t} — ${oneLine(h.note)}`).join(", ")}`);
  }
  return lines.join("\n\n");
}

function verdictOf(e: DigestEntry): Verdict {
  if (e.summary?.ok === true) return e.summary.summary.verdict;
  return e.verdict ?? "skim";
}

export function renderDigest(model: RenderModel): { text: string; counts: RenderCounts } {
  const counts: RenderCounts = { watch: 0, skim: 0, skip: 0, noTranscript: 0, unreadable: 0, posts: 0 };
  const groups: Record<Verdict, DigestEntry[]> = { watch: [], skim: [], skip: [] };
  const noTranscript: DigestEntry[] = [];
  const posts: Record<Verdict, DigestEntry[]> = { watch: [], skim: [], skip: [] };
  const postsFailed: DigestEntry[] = [];
  const listed: DigestEntry[] = [];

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
      counts[v]++;
      if (e.summary?.ok !== true) counts.unreadable++;
      listed.push(e);
    } else {
      counts.posts++;
      if (e.summary === null) postsFailed.push(e);
      else posts[verdictOf(e)].push(e);
      if (e.summary !== null && e.summary.ok !== true) counts.unreadable++;
      listed.push(e);
    }
  }

  const total = counts.watch + counts.skim + counts.skip;
  const range = polishRange(listed.map((e) => warsawDate(e.publishedAt)), model.buildDate);
  const blocks: string[] = [
    `# AI Digest — tydzień ${model.week} (${range})`,
    `${total} nowych · ${counts.watch} warto obejrzeć · ${counts.skim} przejrzeć · ${counts.skip} pomiń` +
      (counts.posts > 0 ? ` · blogi: ${counts.posts}` : ""),
  ];
  if (listed.length === 0) blocks.push("Brak nowych pozycji od poprzedniego digestu.");

  const section = (title: string, es: DigestEntry[], body: (e: DigestEntry) => string, sep: string) => {
    if (es.length === 0) return;
    blocks.push(`## ${title}`, es.map(body).join(sep));
  };
  const line = (e: DigestEntry) => {
    const who = channel(e, model.labels);
    const tail = e.summary?.ok === true ? oneLine(e.summary.summary.verdict_reason) : UNREADABLE;
    return `- ${link(e)} — ${who} · ${tail}`;
  };
  const body = (e: DigestEntry) =>
    e.summary?.ok === true ? fullEntry(e, channel(e, model.labels)) : line(e);
  const sepFor = (es: DigestEntry[]) => (es.every((e) => e.summary?.ok !== true) ? "\n" : "\n\n");

  section("🎯 Warto obejrzeć", groups.watch, body, sepFor(groups.watch));
  section("👀 Przejrzeć", groups.skim, body, sepFor(groups.skim));
  section("⏭ Pomiń", groups.skip, line, "\n");
  const postWho = (e: DigestEntry) => blogLabel(e.sourceId);
  const partial = (e: DigestEntry) => (e.textComplete === false ? PARTIAL : "");
  const postLine = (e: DigestEntry) => {
    if (e.summary === null) return `- ${link(e)} — ${postWho(e)}${SUMMARY_FAILED}`;
    const tail = e.summary.ok ? oneLine(e.summary.summary.verdict_reason) : UNREADABLE;
    return `- ${link(e)} — ${postWho(e)} · ${tail}${e.summary.ok ? partial(e) : ""}`;
  };
  const postItems = [...posts.watch, ...posts.skim, ...posts.skip, ...postsFailed];
  if (postItems.length > 0) {
    const rendered = postItems.map((e) => ({
      full: e.summary?.ok === true && e.summary.summary.verdict !== "skip",
      text: e.summary?.ok === true && e.summary.summary.verdict !== "skip" ? fullEntry(e, postWho(e)) : postLine(e),
    }));
    let acc = rendered[0]!.text;
    for (let i = 1; i < rendered.length; i++) {
      const sep = rendered[i - 1]!.full || rendered[i]!.full ? "\n\n" : "\n";
      acc += sep + rendered[i]!.text;
    }
    blocks.push("## 📝 Blogi", acc);
  }
  section("⚠️ Bez transkryptu", noTranscript, (e) => `- ${link(e)}${e.summaryFailed ? SUMMARY_FAILED : ""}`, "\n");

  return { text: `${blocks.join("\n\n")}\n`, counts };
}
