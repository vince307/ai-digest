import { isAbsolute, relative, resolve } from "node:path";
import { engineRoot } from "../status/engine-root";

type Env = Record<string, string | undefined>;

/**
 * True when `AI_DIGEST_E2E_DIR` is an absolute path and the engine root is absolute and strictly inside it
 * (no `..` escape). The one directory rule behind every E2E-only switch (`fakeAccepted`, `crashAccepted`).
 */
export function engineRootInsideE2eDir(env: Env): boolean {
  const dir = env.AI_DIGEST_E2E_DIR?.trim();
  const root = engineRoot(env);
  if (!dir || root === null || !isAbsolute(dir) || !isAbsolute(root)) return false;
  const rel = relative(resolve(dir), resolve(root));
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}
