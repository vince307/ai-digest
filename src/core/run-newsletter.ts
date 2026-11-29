import { closeNewsletterDbs } from "./db/newsletter";
import { pruneNewsletter, removeSubscriber, subscriberCounts, type NewsletterDeps } from "./newsletter/operations";

export interface RunNewsletterDeps {
  /** Directory holding `data/`; never read from the environment. */
  root: string;
  env: Record<string, string | undefined>;
  now?: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunNewsletterDeps(root: string): RunNewsletterDeps {
  return { root, env: process.env, out: (line) => console.log(line), err: (line) => console.error(line) };
}

const USAGE = "usage: newsletter counts | remove <address> | prune";

/**
 * The emergency twin of the portal's newsletter operations and the daily prune step's entry (FR-015). Output is counts
 * and fixed words, never an address. Exit 0 ok, 1 `remove` not_found/invalid, 2 usage, busy store or a store fault.
 */
export async function runNewsletter(deps: RunNewsletterDeps, args: string[]): Promise<number> {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const ops: NewsletterDeps = deps.now ? { now: deps.now } : {};
  const [command, ...rest] = args;
  const usage = (): number => {
    deps.err(USAGE);
    return 2;
  };
  const storeFault = (word: string, state: string, fault?: string): number => {
    deps.err(`newsletter: ${word} store=${state}${fault ? ` | ${fault}` : ""}`);
    return 2;
  };
  try {
    switch (command) {
      case "counts": {
        if (rest.length > 0) return usage();
        const v = subscriberCounts(env, ops);
        if (v.state === "absent") deps.out("newsletter: counts store=absent");
        else if (v.state === "ok") deps.out(`newsletter: counts confirmed=${v.confirmed} pending=${v.pending}`);
        else return storeFault("counts", v.state, v.fault);
        return 0;
      }
      case "prune": {
        if (rest.length > 0) return usage();
        const v = pruneNewsletter(env, ops);
        if (v.state === "absent") deps.out("newsletter: prune store=absent");
        else if (v.state === "ok") deps.out(`newsletter: prune deleted=${v.deleted} pending=${v.pending} confirmed=${v.confirmed}`);
        else return storeFault("prune", v.state, v.fault);
        return 0;
      }
      case "remove": {
        if (rest.length !== 1) return usage();
        const r = removeSubscriber(env, rest[0], ops);
        if (r === "busy" || r === "failed") return storeFault("remove", r === "busy" ? "busy" : "unavailable");
        deps.out(`newsletter: remove result=${r}`);
        return r === "ok" ? 0 : 1;
      }
      default:
        return usage();
    }
  } finally {
    closeNewsletterDbs();
  }
}
