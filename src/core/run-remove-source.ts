import { removeSource, type SourceOpsDeps } from "./sources/operations";

export interface RunRemoveSourceDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunRemoveSourceDeps(root: string): RunRemoveSourceDeps {
  return { root, out: (line) => console.log(line), err: (line) => console.error(line) };
}

/** Exit codes: 0 removed, 1 refused, 2 usage, busy or failed. No network, no key. */
export async function runRemoveSource(deps: RunRemoveSourceDeps, input: string | undefined): Promise<number> {
  if (!input?.trim()) {
    deps.err("Usage: remove-source <@handle|feed url>");
    return 2;
  }
  const opsDeps: SourceOpsDeps = { root: deps.root, env: {}, fetch, feedFetch: fetch };
  const result = await removeSource(opsDeps, input);
  switch (result.status) {
    case "removed":
      deps.out(`Removed ${result.key}`);
      return 0;
    case "refused":
      deps.err(`Refused ${input.trim()}: ${result.reason}`);
      return 1;
    case "busy":
      deps.err("Error: the sources store is busy; try again in a moment");
      return 2;
    case "failed":
      deps.err(`Error: ${result.detail}`);
      return 2;
  }
}
