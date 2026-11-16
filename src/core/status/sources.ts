import { loadSources, sourcesFailureWord } from "../config/sources";
import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass, type ReadOnlyDeps } from "../db/read-only";
import { createSourceHealthStore } from "../db/source-health";
import { engineDbPath, resolveSources } from "../paths";
import { blogLabel } from "../summarise/blog-label";
import { engineRoot } from "./engine-root";
import { toSourceState, type SourceState } from "./dashboard";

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
 * engine database can be read. The list never depends on the database. Never throws.
 */
export function readSourceStates(env: Record<string, string | undefined>, deps: ReadOnlyDeps = {}): SourceStates {
  const root = engineRoot(env);
  if (root === null) return { state: "unavailable", reason: "not_configured" };
  let yaml: ReturnType<typeof loadSources>;
  try {
    yaml = loadSources(resolveSources(root).path);
  } catch (e) {
    return { state: "unavailable", reason: `sources_${sourcesFailureWord(e)}` };
  }
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env, ...deps });
  const pass = handle.ok ? withReadPass(handle, (db) => createSourceHealthStore(db).list()) : handle;
  const health = new Map((pass.ok ? pass.value : []).map((r) => [r.source, r]));
  return {
    sources: [
      ...yaml.youtube.map((c) => toSourceState(health.get(c.handle), c.handle, "youtube", c.handle)),
      ...yaml.blogs.map((b) => toSourceState(health.get(b.url), b.url, "blog", blogLabel(b.url))),
    ],
    channelsEnabled: Boolean(env.YOUTUBE_API_KEY?.trim()),
    statesKnown: pass.ok,
  };
}
