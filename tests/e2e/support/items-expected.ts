// TEST-ONLY: prints what the items list and item page must show, computed by the engine's own read model
// (`readItemList` / `readItem`) on the seeded database, as one JSON line. Playwright cannot load engine code
// (`import.meta`), so a spec runs this through tsx. Usage: tsx tests/e2e/support/items-expected.ts <absolute root> <q-text>
import { formatWeekLabel } from "../../../src/core/status/format";
import { parseItemQuery } from "../../../src/core/status/item-query";
import { SEED_SOURCES } from "./seed-constants";
import { readItem, readItemList } from "../../../src/core/status/items";

const [root = "", search = ""] = process.argv.slice(2);
const env = { AI_DIGEST_ROOT: root };
const now = new Date();

function list(params: Record<string, string>) {
  const r = readItemList(env, parseItemQuery(params), now);
  if (r.state !== "ok") {
    console.error(`items-expected: ${r.state}`);
    process.exit(2);
  }
  const weeks: string[] = [];
  for (const row of r.rows) {
    const label = row.week === null ? "Jeszcze nie w digeście" : formatWeekLabel(row.week);
    if (weeks[weeks.length - 1] !== label) weeks.push(label);
  }
  return {
    total: r.total,
    ids: r.rows.map((row) => row.id),
    weeks,
    weekValues: r.weeks.map((w) => w.week),
    sources: r.sources.map((s) => s.value),
  };
}

const all = list({});
const out = {
  all,
  none: list({ verdict: "none" }),
  unclaimed: list({ week: "none" }),
  weekFirst: list({ week: all.weekValues[0] ?? "" }),
  steady: list({ source: SEED_SOURCES.steady }),
  search: list({ q: search }),
  details: Object.fromEntries(
    all.ids.map((id) => {
      const r = readItem(env, id, now);
      return [id, r.state === "ok" ? { url: r.item.url, title: r.item.title } : null];
    }),
  ),
};
console.log(JSON.stringify(out));
