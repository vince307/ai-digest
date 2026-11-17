import { loadSources } from "./config/sources";
import { readSettingsState } from "./db/settings";
import { resolveSources } from "./paths";
import { imagePrompt } from "./settings/defaults";
import { effectiveSummariseConfig } from "./settings/effective";
import { readPoolSizes } from "./settings/pool";
import { isPromptKind, PROMPT_KINDS, type PromptKind } from "./settings/models";
import { resetPromptToDefault, restorePromptVersion, setModel, setPool, type SettingsResult } from "./settings/operations";
import { setFilters } from "./sources/operations";

export interface RunSettingsDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunSettingsDeps(root: string): RunSettingsDeps {
  return { root, out: (line) => console.log(line), err: (line) => console.error(line) };
}

const USAGE = "Usage: settings show | set-filters <min_sec> <max_days> | set-model <id> | set-pool <thread> <day> | restore <kind> <id> | default <kind>  (kind: summarise | summarise-post)";
const INT = /^\d{1,9}$/;

/**
 * The emergency entry to the portal's settings operations (FR-015). The store reads the root from a fresh env built
 * from the root this command resolved, never from `process.env`: a stray `AI_DIGEST_ENGINE_ROOT` must not redirect it.
 * Exit 0 ok, 1 refused, 2 usage, busy or failed.
 */
export async function runSettings(deps: RunSettingsDeps, args: string[]): Promise<number> {
  const env = { AI_DIGEST_ROOT: deps.root };
  const [command, ...rest] = args;
  const usage = (): number => {
    deps.err(USAGE);
    return 2;
  };
  const report = (r: SettingsResult): number => {
    if (r.result === "ok") {
      deps.out("ok");
      return 0;
    }
    if (r.result === "refused") {
      deps.err(`Refused: ${r.reason}`);
      return 1;
    }
    deps.err(`Error: ${r.cause}`);
    return 2;
  };

  switch (command) {
    case "show": {
      if (rest.length > 0) return usage();
      try {
        const f = loadSources(resolveSources(deps.root).path).filters;
        deps.out(`filters min_duration_sec=${f.min_duration_sec} max_age_days=${f.max_age_days}`);
      } catch {
        deps.out("filters unreadable");
      }
      const state = readSettingsState(env);
      const ok = state.state === "ok" ? state : null;
      // The model `summarise` will use: an off-list stored id falls back to the image model, as in the engine.
      const effective = effectiveSummariseConfig(env);
      deps.out(`model=${effective.model} source=${effective.modelSource}`);
      for (const kind of PROMPT_KINDS) {
        const active = ok?.active[kind] ?? "default";
        const sha = active === "default" ? imagePrompt(kind).sha256 : (ok?.versions[kind].find((v) => v.id === active)?.sha256 ?? "");
        deps.out(`prompt kind=${kind} active=${active === "default" ? "default" : `v${active}`} sha=${sha.slice(0, 8)} versions=${ok?.versions[kind].length ?? 0}`);
      }
      try {
        const p = readPoolSizes(env);
        deps.out(`pool thread=${p.thread} day=${p.day} source=${p.source}`);
      } catch {
        deps.out("pool unreadable");
      }
      deps.out(`settings=${state.state}`);
      return 0;
    }
    case "set-filters": {
      if (rest.length !== 2 || !rest.every((v) => INT.test(v))) return usage();
      const result = await setFilters({ root: deps.root, env: {}, fetch }, { minDurationSec: Number(rest[0]), maxAgeDays: Number(rest[1]) });
      if (result.status === "ok") {
        deps.out("ok");
        return 0;
      }
      if (result.status === "refused") {
        deps.err(`Refused: ${result.reason}`);
        return 1;
      }
      deps.err(result.status === "busy" ? "Error: the sources store is busy; try again in a moment" : `Error: ${result.detail}`);
      return 2;
    }
    case "set-model":
      return rest.length === 1 && rest[0] ? report(setModel(env, rest[0])) : usage();
    case "set-pool":
      return rest.length === 2 && rest.every((v) => INT.test(v)) ? report(setPool(env, { thread: Number(rest[0]), day: Number(rest[1]) })) : usage();
    case "restore": {
      if (rest.length !== 2 || !isPromptKind(rest[0]) || !INT.test(rest[1])) return usage();
      return report(restorePromptVersion(env, rest[0] as PromptKind, Number(rest[1])));
    }
    case "default":
      return rest.length === 1 && isPromptKind(rest[0]) ? report(resetPromptToDefault(env, rest[0])) : usage();
    default:
      return usage();
  }
}
