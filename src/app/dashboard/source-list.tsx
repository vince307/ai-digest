import { Card, SourceAvatar } from "@/components/reading-desk/primitives";
import type { SourceState, SourceStateWord } from "../../core/status/dashboard";
import { formatWarsaw } from "../../core/status/format";
import { AlertTriangle, CheckIcon, XCircle } from "./icons";

// DESIGN-GAP: the kit has no source row; a 48 px row with the avatar, name, „Kanał” / „Blog”, a state word with an
// icon, „od <data>” and the stored reason is chosen here (change.md DESIGN-GAP 3).
const WORD: Record<SourceStateWord, { word: string; Icon: typeof CheckIcon; tone: string }> = {
  ok: { word: "OK", Icon: CheckIcon, tone: "text-success" },
  failed: { word: "Błąd", Icon: XCircle, tone: "text-destructive" },
  empty: { word: "Brak wpisów", Icon: AlertTriangle, tone: "text-warning" },
  never: { word: "Jeszcze nie sprawdzono", Icon: AlertTriangle, tone: "text-text-muted" },
};

export function SourceList({ sources }: { sources: SourceState[] }) {
  return (
    <Card title="Źródła" id="sources">
      <ul className="divide-y">
        {sources.map((s) => {
          const { word, Icon, tone } = WORD[s.state];
          return (
            <li key={s.source} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <SourceAvatar name={s.label} />
              <span className="font-semibold break-all">{s.label}</span>
              <span className="text-small text-text-muted">{s.kind === "youtube" ? "Kanał" : "Blog"}</span>
              <span className="inline-flex items-center gap-1.5">
                <Icon className={`size-4 shrink-0 ${tone}`} />
                {word}
              </span>
              {s.state !== "ok" && s.state !== "never" && s.since && (
                <span className="text-small text-text-muted">od {formatWarsaw(s.since)}</span>
              )}
              {s.reason && s.state !== "ok" && <span className="text-small break-all text-text-muted">{s.reason}</span>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
