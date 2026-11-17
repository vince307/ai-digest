import { Card } from "@/components/reading-desk/primitives";
import { SourceRow } from "@/components/reading-desk/source-row";
import type { SourceState } from "../../core/status/dashboard";

export function SourceList({ sources }: { sources: SourceState[] }) {
  return (
    <Card title="Źródła" id="sources">
      <ul className="divide-y">
        {sources.map((s) => (
          <SourceRow key={s.source} source={s} />
        ))}
      </ul>
    </Card>
  );
}
