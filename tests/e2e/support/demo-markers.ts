// TEST-ONLY: plants (and removes) the private values the demo specs must never see in a demo response: a stored digest
// recipient and a stored prompt body. Runs through tsx (it imports engine code that uses `import.meta`) against the E2E
// engine root under $AI_DIGEST_E2E_DIR only, through the same operations the portal's /settings runs.
// Usage: tsx tests/e2e/support/demo-markers.ts set|clear
import { isAbsolute, join, relative, resolve } from "node:path";
import { resetPromptToDefault, resetRecipients, savePromptVersion, setRecipients } from "../../../src/core/settings/operations";
import { DEMO_PRIVATE } from "./seed-constants";

const REPO = resolve(__dirname, "../../..");

function root(): string {
  const dir = process.env.AI_DIGEST_E2E_DIR ?? "";
  if (dir.trim() === "" || !isAbsolute(dir)) throw new Error("demo-markers: AI_DIGEST_E2E_DIR is empty or relative");
  const r = join(dir, "root");
  const rel = relative(join(REPO, "data"), r);
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) throw new Error("demo-markers: root is inside the repo data/");
  return r;
}

const env = { AI_DIGEST_ROOT: root() };
const results =
  process.argv[2] === "set"
    ? [setRecipients(env, DEMO_PRIVATE.recipient), savePromptVersion(env, "summarise", `${DEMO_PRIVATE.promptBody}\nStreszczaj po polsku.`)]
    : process.argv[2] === "clear"
      ? [resetRecipients(env), resetPromptToDefault(env, "summarise")]
      : null;
if (results === null) throw new Error("usage: demo-markers set|clear");
for (const r of results) if (r.result !== "ok") throw new Error(`demo-markers: ${JSON.stringify(r)}`);
