// TEST-ONLY: prints the numbers the dashboard must show, computed by the engine's own stores on the seeded
// database (opened read-only), as one JSON line. Playwright cannot load engine code (`import.meta`), so a spec
// runs this through tsx. Usage: tsx tests/e2e/support/engine-expected.ts <absolute root>
import { createDigestStore } from "../../../src/core/db/digests";
import { engineMigrationsDir } from "../../../src/core/db/open";
import { openReadOnly } from "../../../src/core/db/read-only";
import { createSummaryStore } from "../../../src/core/db/summaries";
import { createTranscriptStore } from "../../../src/core/db/transcripts";
import { engineDbPath } from "../../../src/core/paths";
import { digestCounts, itemVerdict } from "../../../src/core/status/verdict";

const opened = openReadOnly(engineDbPath(process.argv[2] ?? ""), engineMigrationsDir);
if (!opened.ok) {
  console.error(`engine-expected: ${opened.state} ${opened.code}`);
  process.exit(2);
}
const db = opened.db;
try {
  const now = new Date();
  const summaries = createSummaryStore(db);
  const eligible = createDigestStore(db).eligible(now);
  const { watch, skim, skip, withoutVerdict } = digestCounts(eligible, (r) =>
    itemVerdict(
      { kind: "ready", section: r.section, cause: r.section === "no_transcript" ? "transcript" : "summary" },
      r.section === "no_transcript" ? undefined : summaries.get(r.id)?.summary,
    ),
  );
  const out = {
    watch,
    skim,
    skip,
    withoutVerdict,
    waitingVideos: createTranscriptStore(db).waitingVideos(now).length,
    waitingForSummary: summaries.waitingForSummary().length,
  };
  console.log(JSON.stringify(out));
} finally {
  db.close();
}
