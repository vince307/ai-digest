import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass, type ReadOnlyDeps } from "../db/read-only";
import { createSourceHealthStore } from "../db/source-health";
import { engineDbPath } from "../paths";
import { portalLog, type LogDeps } from "../portal/log";
import { blogLabel } from "../summarise/blog-label";
import { engineRoot } from "./engine-root";
import { toSourceState, type SourceState } from "./dashboard";
import { loadSourcesList } from "./sources-list";

export type SourceStates =
  | {
      sources: SourceState[];
      /** The portal can resolve YouTube channels (the key is in its environment); presence only, never the value. */
      channelsEnabled: boolean;
      /** False when the engine database could not be read: the list is still the store's, the state words are not known. */
      statesKnown: boolean;
    }
  | { state: "unavailable"; reason: string };

/**
 * The /sources list: the sources of the effective store (`resolveSources`), each with its last `fetch` outcome when the
 * engine database can be read. A missing or unreadable database only hides the states; an unclassifiable error in the
 * pass answers „unavailable” with one logged line. Never throws.
 */
export function readSourceStates(env: Record<string, string | undefined>, deps: ReadOnlyDeps & { log?: LogDeps } = {}): SourceStates {
  const root = engineRoot(env);
  if (root === null) return { state: "unavailable", reason: "not_configured" };
  const loaded = loadSourcesList(root, { log: deps.log });
  if (!loaded.ok) return { state: "unavailable", reason: loaded.reason };
  const yaml = loaded.sources;
  try {
    const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env, ...deps });
    if (!handle.ok) portalLog(`engine_db=${handle.state} code=${handle.code}`, {}, deps.log);
    const pass = handle.ok ? withReadPass(handle, (db) => createSourceHealthStore(db).list(), { log: deps.log }) : handle;
    const health = new Map((pass.ok ? pass.value : []).map((r) => [r.source, r]));
    return {
      sources: [
        ...yaml.youtube.map((c) => toSourceState(health.get(c.handle), c.handle, "youtube", c.handle)),
        ...yaml.blogs.map((b) => toSourceState(health.get(b.url), b.url, "blog", blogLabel(b.url))),
      ],
      channelsEnabled: Boolean(env.YOUTUBE_API_KEY?.trim()),
      statesKnown: pass.ok,
    };
  } catch (e) {
    // One `engine_db=error | Name CODE` line: the same line `withReadPass` logs before its rethrow is deduped by
    // `portalLog`, and a throw from anywhere else in the pass is logged here. The page shows „unavailable”.
    portalLog("engine_db=error", { error: e }, deps.log);
    return { state: "unavailable", reason: "engine_error" };
  }
}
