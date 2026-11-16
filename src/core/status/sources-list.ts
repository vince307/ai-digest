import { loadSources, sourcesFailureWord, type Sources } from "../config/sources";
import { portalLog, type LogDeps } from "../portal/log";
import { resolveSources } from "../paths";

export type SourcesLoad = { ok: true; sources: Sources } | { ok: false; reason: string };

/**
 * Loads the effective sources list (`resolveSources`, the data store over the root file) in the one place the portal's
 * read side does it. A failure answers `sources_<word>` (a code of the failing call, or `invalid`); it is logged as
 * `portal: sources=<word>` unless the caller already reports its own line (`quiet`). Never throws.
 */
export function loadSourcesList(root: string, deps: { log?: LogDeps; quiet?: boolean } = {}): SourcesLoad {
  try {
    return { ok: true, sources: loadSources(resolveSources(root).path) };
  } catch (e) {
    const word = sourcesFailureWord(e);
    if (!deps.quiet) portalLog(`sources=${word}`, {}, deps.log);
    return { ok: false, reason: `sources_${word}` };
  }
}
