import type { ReactNode } from "react";
import { SourceAvatar } from "@/components/reading-desk/primitives";
import { AlertTriangleIcon, CheckIcon, XCircleIcon } from "@/components/reading-desk/icons";
import type { SourceState, SourceStateWord } from "../../core/status/dashboard";
import { formatWarsaw } from "../../core/status/format";

// DESIGN-GAP: the kit has no source row; a 48 px row with the avatar, name, „Kanał” / „Blog”, a state word with an
// icon, „od <data>” and the stored reason is chosen here (change.md DESIGN-GAP 3). Shared by the dashboard list and
// the /sources page.
const WORD: Record<SourceStateWord, { word: string; Icon: typeof CheckIcon; tone: string }> = {
  ok: { word: "OK", Icon: CheckIcon, tone: "text-success" },
  failed: { word: "Błąd", Icon: XCircleIcon, tone: "text-destructive" },
  empty: { word: "Brak wpisów", Icon: AlertTriangleIcon, tone: "text-warning" },
  never: { word: "Jeszcze nie sprawdzono", Icon: AlertTriangleIcon, tone: "text-text-muted" },
};

/** `hideState`: the engine database cannot be read, so no state word is shown. `action` is a trailing control. */
export function SourceRow({
  source: s,
  hideState = false,
  action,
}: {
  source: SourceState;
  hideState?: boolean;
  action?: ReactNode;
}) {
  const { word, Icon, tone } = WORD[s.state];
  // The row's text wraps in its own column, so a trailing action keeps one place (right, centred) on every row.
  return (
    <li className="flex min-h-11 items-center gap-3 py-1.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <SourceAvatar name={s.label} />
        <span className="font-semibold break-all">{s.label}</span>
        <span className="text-small text-text-muted">{s.kind === "youtube" ? "Kanał" : "Blog"}</span>
        {!hideState && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Icon className={`size-4 shrink-0 ${tone}`} />
              {word}
            </span>
            {s.state !== "ok" && s.state !== "never" && s.since && (
              <span className="text-small text-text-muted">od {formatWarsaw(s.since)}</span>
            )}
            {s.reason && s.state !== "ok" && <span className="text-small break-all text-text-muted">{s.reason}</span>}
          </>
        )}
      </div>
      {action && <span className="shrink-0">{action}</span>}
    </li>
  );
}
