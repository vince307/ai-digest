import type { DigestEntry } from "../db/digests";
import type { Verdict } from "../summarise/schema";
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

function fullEntry(e: DigestEntry, who: string): string {
  if (e.summary?.ok !== true) throw new Error("fullEntry needs a valid summary");
  const s = e.summary.summary;
  const head = [who, e.durationSec == null ? null : minutes(e.durationSec), warsawDate(e.publishedAt)]
    .filter((p) => p !== null)
    .join(" · ");
  const lines = [`### ${link(e)} — ${head}`, `TL;DR ${oneLine(s.tldr)}`];
  if (s.whats_new.length > 0) lines.push(`**Nowe:** ${s.whats_new.map(oneLine).join("; ")}`);
  lines.push(`**Dla kogo:** ${oneLine(s.for_whom)}`);
  if (s.highlights.length > 0) {
    lines.push(`**Fragmenty:** ${s.highlights.map((h) => `${h.t} — ${oneLine(h.note)}`).join(", ")}`);
  }
  return lines.join("\n\n");
}

function verdictOf(e: DigestEntry): Verdict {
  if (e.summary?.ok === true) return e.summary.summary.verdict;
  return e.verdict ?? "skim";
}

export function renderDigest(model: RenderModel): { text: string; counts: RenderCounts } {
  const counts: RenderCounts = { watch: 0, skim: 0, skip: 0, noTranscript: 0, unreadable: 0 };
  const groups: Record<Verdict, DigestEntry[]> = { watch: [], skim: [], skip: [] };
  const noTranscript: DigestEntry[] = [];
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
    }
  }

  const total = counts.watch + counts.skim + counts.skip;
  const range = polishRange(listed.map((e) => warsawDate(e.publishedAt)), model.buildDate);
  const blocks: string[] = [
    `# AI Digest — tydzień ${model.week} (${range})`,
    `${total} nowych · ${counts.watch} warto obejrzeć · ${counts.skim} przejrzeć · ${counts.skip} pomiń`,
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
  section("⚠️ Bez transkryptu", noTranscript, (e) => `- ${link(e)}${e.summaryFailed ? SUMMARY_FAILED : ""}`, "\n");

  return { text: `${blocks.join("\n\n")}\n`, counts };
}
