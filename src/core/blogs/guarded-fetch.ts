import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { isBlockedAddress } from "../net/address";

/** The destination of a hop resolves to (or is) a non-public address. Carries no URL or address. */
export class BlockedAddressError extends Error {
  constructor() {
    super("destination address is not allowed");
    this.name = "BlockedAddressError";
  }
}

type LookupAnswer = { address: string; family: number };
type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAnswer[], family?: number) => void;
type LookupFunction = (hostname: string, options: dns.LookupOptions, callback: LookupCallback) => void;

export interface GuardedFetchOptions {
  isBlocked?: (ip: string) => boolean;
  lookup?: LookupFunction;
  maxRedirects?: number;
}

const REDIRECT = new Set([301, 302, 303, 307, 308]);
const NO_BODY = new Set([101, 204, 205, 304]);

/**
 * A `fetch` for a destination a user typed in: GET only, http(s) only, and every hop (the first request and each
 * manually followed redirect) refuses a non-public address, a literal one before dialing and a resolved one in the
 * connection's own `lookup`, so the address checked is the address dialed. Each request has its own agent, so a proxy
 * in the environment can never carry the request to a target the guard did not see.
 */
export function createGuardedFetch(opts: GuardedFetchOptions = {}): typeof fetch {
  const isBlocked = opts.isBlocked ?? isBlockedAddress;
  const lookup = opts.lookup ?? (dns.lookup as unknown as LookupFunction);
  const maxRedirects = opts.maxRedirects ?? 5;

  const guardedLookup = (hostname: string, options: dns.LookupOptions, callback: LookupCallback): void => {
    lookup(hostname, { ...options, all: true }, (err, answers) => {
      if (err) return callback(err, "", 0);
      const list = Array.isArray(answers) ? answers : [];
      if (list.length === 0 || list.some((a) => isBlocked(a.address))) return callback(new BlockedAddressError(), "", 0);
      if (options.all) return callback(null, list);
      callback(null, list[0].address, list[0].family);
    });
  };

  function hop(url: URL, init: RequestInit | undefined): Promise<{ res: http.IncomingMessage; agent: http.Agent }> {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return Promise.reject(new Error("request refused: only http(s) URLs are supported (scheme)"));
    }
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) !== 0 && isBlocked(host)) return Promise.reject(new BlockedAddressError());
    const secure = url.protocol === "https:";
    const agent = secure ? new https.Agent({ keepAlive: false }) : new http.Agent({ keepAlive: false });
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
    return new Promise((resolve, reject) => {
      const req = (secure ? https : http).request(
        url,
        { method: "GET", headers, agent, lookup: guardedLookup as never, signal: init?.signal ?? undefined },
        (res) => resolve({ res, agent }),
      );
      req.on("error", (err) => {
        agent.destroy();
        reject(err);
      });
      req.end();
    });
  }

  return (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    let url = new URL(input instanceof Request ? input.url : String(input));
    for (let redirects = 0; ; redirects++) {
      const { res, agent } = await hop(url, init);
      const status = res.statusCode ?? 0;
      const location = res.headers.location;
      if (REDIRECT.has(status) && location) {
        res.destroy();
        agent.destroy();
        if (redirects >= maxRedirects) throw new Error("request refused: too many redirects");
        url = new URL(location, url);
        continue;
      }
      res.once("close", () => agent.destroy());
      const headers = new Headers();
      for (const [k, v] of Object.entries(res.headers)) {
        if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
        else if (v !== undefined) headers.set(k, v);
      }
      if (NO_BODY.has(status)) {
        res.destroy();
        return new Response(null, { status, headers });
      }
      return new Response(Readable.toWeb(res) as unknown as ReadableStream, { status, statusText: res.statusMessage, headers });
    }
  }) as typeof fetch;
}
