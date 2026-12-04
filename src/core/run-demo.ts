import { closeDemoDbs } from "./db/demo";
import { demoCounts, listDemoContacts, pruneDemo, removeDemoContact, type DemoDeps } from "./demo/operations";

export interface RunDemoDeps {
  /** Directory holding `data/`; never read from the environment. */
  root: string;
  env: Record<string, string | undefined>;
  now?: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunDemoDeps(root: string): RunDemoDeps {
  return { root, env: process.env, out: (line) => console.log(line), err: (line) => console.error(line) };
}

export const USAGE = "usage: demo counts | list | remove <address> | prune";

/**
 * The emergency twin of the portal's demo operations and the daily `demo-prune` step's entry (FR-015). Output is counts
 * and fixed words; only `list` prints an address (operator stdout). Exit 0 ok, 1 `remove` not_found/invalid, 2 usage, a
 * busy or faulty store.
 */
export async function runDemo(deps: RunDemoDeps, args: string[]): Promise<number> {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const ops: DemoDeps = deps.now ? { now: deps.now } : {};
  const [command, ...rest] = args;
  const usage = (): number => {
    deps.err(USAGE);
    return 2;
  };
  const storeFault = (word: string, state: string, fault?: string): number => {
    deps.err(`demo: ${word} store=${state}${fault ? ` | ${fault}` : ""}`);
    return 2;
  };
  try {
    switch (command) {
      case "counts": {
        if (rest.length > 0) return usage();
        const v = demoCounts(env, ops);
        if (v.state === "absent") deps.out("demo: counts store=absent");
        else if (v.state === "ok") deps.out(`demo: counts contacts=${v.contacts} new7d=${v.new7d} sessions=${v.sessions}`);
        else return storeFault("counts", v.state, v.fault);
        return 0;
      }
      case "list": {
        if (rest.length > 0) return usage();
        const v = listDemoContacts(env, ops);
        if (v.state === "absent") deps.out("demo: list store=absent");
        else if (v.state === "ok") for (const c of v.contacts) deps.out(`demo: contact first_entry=${(c.firstEntryAt ?? "-").slice(0, 10)} entries=${c.entries} address=${c.address}`);
        else return storeFault("list", v.state);
        return 0;
      }
      case "prune": {
        if (rest.length > 0) return usage();
        const v = pruneDemo(env, ops);
        if (v.state === "absent") deps.out("demo: prune store=absent");
        else if (v.state === "ok") deps.out(`demo: prune deleted=${v.deleted} contacts=${v.contacts}`);
        else return storeFault("prune", v.state, v.fault);
        return 0;
      }
      case "remove": {
        if (rest.length !== 1) return usage();
        const r = removeDemoContact(env, rest[0], ops);
        if (r === "busy" || r === "failed") return storeFault("remove", r === "busy" ? "busy" : "unavailable");
        deps.out(`demo: remove result=${r}`);
        return r === "ok" ? 0 : 1;
      }
      default:
        return usage();
    }
  } finally {
    closeDemoDbs();
  }
}
