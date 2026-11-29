import { closeGuestsDbs } from "./db/guests";
import {
  disableGuest,
  enableGuest,
  inviteGuest,
  listGuestsView,
  reinviteGuest,
  removeGuest,
  type GuestDeps,
  type InviteResult,
  type OpResult,
} from "./guests/operations";
import { readTransportConfig, type MailTransport } from "./mail/smtp";
import { readSessionConfig } from "./portal/config";

export interface RunGuestsDeps {
  /** Directory holding `data/`; never read from the environment. */
  root: string;
  env: Record<string, string | undefined>;
  transport?: MailTransport;
  now?: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunGuestsDeps(root: string): RunGuestsDeps {
  return { root, env: process.env, out: (line) => console.log(line), err: (line) => console.error(line) };
}

const USAGE = "usage: guests list | invite <address> | reinvite <id> | disable <id> | enable <id> | remove <id>";
const ID = /^[1-9]\d{0,8}$/;
const day = (iso: string | null) => (iso === null ? "-" : iso.slice(0, 10));

/**
 * The emergency twin of the portal's guest operations (FR-015). Output is the id and fixed words, never an address,
 * except `list`, which prints the address on the operator's stdout. `invite`/`reinvite` read `PORTAL_PUBLIC_URL` and the
 * SMTP variables from the process environment. Exit 0 ok, 1 refused/failed/cap, 2 usage, configuration, busy or failed store.
 */
export async function runGuests(deps: RunGuestsDeps, args: string[]): Promise<number> {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const ops: GuestDeps = { ...(deps.now ? { now: deps.now } : {}), ...(deps.transport ? { transport: deps.transport } : {}) };
  const [command, ...rest] = args;
  const usage = (): number => {
    deps.err(USAGE);
    return 2;
  };
  try {
    switch (command) {
      case "list": {
        if (rest.length > 0) return usage();
        const view = listGuestsView(env, (deps.now ?? (() => new Date()))());
        if (view.state === "absent" || (view.state === "ok" && view.guests.length === 0)) {
          deps.out("guests: none");
          return 0;
        }
        if (view.state !== "ok") {
          deps.err(`guests: list result=${view.state}`);
          return 2;
        }
        for (const g of view.guests) deps.out(`guest id=${g.id} status=${g.status} activated=${day(g.activatedAt)} last_login=${day(g.lastLoginAt)} address=${g.address}`);
        return 0;
      }
      case "invite": {
        if (rest.length !== 1) return usage();
        const config = missing(env);
        if (config.length > 0) return configError(deps, config);
        return reportInvite(deps, "invite", await inviteGuest(env, rest[0]!, ops));
      }
      case "reinvite": {
        if (rest.length !== 1 || !ID.test(rest[0]!)) return usage();
        const config = missing(env);
        if (config.length > 0) return configError(deps, config);
        const id = Number(rest[0]);
        return reportInvite(deps, "reinvite", await reinviteGuest(env, id, ops), id);
      }
      case "disable":
      case "enable":
      case "remove": {
        if (rest.length !== 1 || !ID.test(rest[0]!)) return usage();
        const id = Number(rest[0]);
        const op = command === "disable" ? disableGuest : command === "enable" ? enableGuest : removeGuest;
        return reportOp(deps, command, op(env, id, ops), id);
      }
      default:
        return usage();
    }
  } finally {
    closeGuestsDbs();
  }
}

function missing(env: Record<string, string | undefined>): string[] {
  const names: string[] = [];
  const session = readSessionConfig(env);
  if (!session.ok) names.push(...session.problems.filter((n) => n !== "AI_DIGEST_ROOT"));
  const transport = readTransportConfig(env);
  if (!transport.ok) names.push(...transport.problems);
  return names;
}

function configError(deps: RunGuestsDeps, names: string[]): number {
  deps.err(`guests: configuration missing or invalid: ${names.join(", ")}`);
  return 2;
}

function reportInvite(deps: RunGuestsDeps, word: "invite" | "reinvite", r: InviteResult, knownId?: number): number {
  let line = `guests: ${word} result=${r.result}`;
  if (r.result === "refused") line += ` reason=${r.reason}`;
  const id = "guestId" in r ? r.guestId : undefined;
  if (id !== undefined) line += ` id=${id}`;
  else if (knownId !== undefined && r.result === "refused") line += ` id=${knownId}`;
  if (r.result === "failed" && r.smtp !== undefined) line += ` smtp=${r.smtp}`;
  if (r.result === "busy") {
    deps.err(line);
    return 2;
  }
  if (r.result === "refused" && r.reason === "config") {
    deps.err(line + (r.missing ? ` missing=${r.missing.join(",")}` : ""));
    return 2;
  }
  deps.out(line);
  return r.result === "sent" ? 0 : 1;
}

function reportOp(deps: RunGuestsDeps, word: string, r: OpResult, id: number): number {
  const line = `guests: ${word} result=${r.result}${r.result === "refused" ? ` reason=${r.reason}` : ""} id=${id}`;
  if (r.result === "busy" || r.result === "failed") {
    deps.err(line);
    return 2;
  }
  deps.out(line);
  return r.result === "ok" ? 0 : 1;
}
