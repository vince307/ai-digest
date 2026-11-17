import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BlockedAddressError, createGuardedFetch } from "./guarded-fetch";

type LookupCb = (err: Error | null, address: string | { address: string; family: number }[], family?: number) => void;
type LookupFn = (hostname: string, options: { all?: boolean; family?: number }, cb: LookupCb) => void;

let server: Server;
let port: number;
let hits: string[];
let handler: (req: IncomingMessage, res: ServerResponse) => void;

beforeEach(async () => {
  hits = [];
  handler = (_req, res) => res.end("ok");
  server = createServer((req, res) => {
    hits.push(`${req.headers.host} ${req.url}`);
    handler(req, res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => new Promise<void>((r) => server.close(() => r())));

/** Every name resolves to the local server; the injected policy decides what is allowed. */
const localLookup: LookupFn = (_h, options, cb) =>
  options.all ? cb(null, [{ address: "127.0.0.1", family: 4 }]) : cb(null, "127.0.0.1", 4);

describe("createGuardedFetch", () => {
  it("returns status and body of an allowed destination", async () => {
    handler = (_req, res) => {
      res.statusCode = 200;
      res.setHeader("content-type", "text/xml");
      res.end("<feed/>");
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    const res = await guarded(`http://feed.test:${port}/a.xml`);
    expect(res.status).toBe(200);
    expect(res.ok).toBe(true);
    expect(await res.text()).toBe("<feed/>");
    expect(hits).toEqual([`feed.test:${port} /a.xml`]);
  });

  it("returns a non-2xx answer as a response", async () => {
    handler = (_req, res) => {
      res.statusCode = 404;
      res.end("nope");
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    const res = await guarded(`http://feed.test:${port}/`);
    expect(res.status).toBe(404);
    expect(res.ok).toBe(false);
  });

  it.each([
    [`http://127.0.0.1:PORT/`],
    [`http://[::1]:PORT/`],
    [`http://[::ffff:127.0.0.1]:PORT/`],
    [`http://[::ffff:7f00:1]:PORT/`],
    [`http://[::ffff:a9fe:a9fe]:PORT/`],
    [`http://0.0.0.0:PORT/`],
    [`http://169.254.169.254:PORT/latest/meta-data`],
    [`http://2130706433:PORT/`],
  ])("refuses the literal address %s with no request reaching the server", async (template) => {
    const guarded = createGuardedFetch({ lookup: (() => {
      throw new Error("lookup must not run for a literal");
    }) as never });
    await expect(guarded(template.replace("PORT", String(port)))).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toEqual([]);
  });

  it("refuses a host whose lookup answers a public and a private address", async () => {
    const mixed: LookupFn = (_h, options, cb) => {
      const answers = [
        { address: "93.184.216.34", family: 4 },
        { address: "127.0.0.1", family: 4 },
      ];
      if (options.all) cb(null, answers);
      else cb(null, answers[0].address, 4);
    };
    const guarded = createGuardedFetch({ lookup: mixed as never });
    await expect(guarded(`http://mixed.test:${port}/`)).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toEqual([]);
  });

  it("refuses a private single answer too (options.all not set)", async () => {
    const single: LookupFn = (_h, _o, cb) => cb(null, "10.0.0.5", 4);
    const guarded = createGuardedFetch({ lookup: single as never });
    await expect(guarded(`http://single.test:${port}/`)).rejects.toBeInstanceOf(BlockedAddressError);
  });

  it("answers an array when the dialer asks for all addresses", async () => {
    let seen: { all?: boolean } | undefined;
    const spy: LookupFn = (_h, options, cb) => {
      seen = options;
      localLookup(_h, options, cb);
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: spy as never });
    expect((await guarded(`http://feed.test:${port}/`)).status).toBe(200);
    expect(seen?.all).toBe(true);
  });

  it("checks every redirect hop: an allowed host redirecting to a blocked one is refused on the second hop", async () => {
    const lookup: LookupFn = (hostname, options, cb) => {
      const address = hostname === "internal.test" ? "10.0.0.9" : "127.0.0.1";
      if (options.all) cb(null, [{ address, family: 4 }]);
      else cb(null, address, 4);
    };
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", `http://internal.test:${port}/secret`);
      res.end();
    };
    const guarded = createGuardedFetch({ isBlocked: (ip) => ip === "10.0.0.9", lookup: lookup as never });
    await expect(guarded(`http://public.test:${port}/start`)).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toEqual([`public.test:${port} /start`]);
  });

  it("refuses a redirect to a literal blocked address", async () => {
    handler = (_req, res) => {
      res.statusCode = 301;
      res.setHeader("location", `http://[::ffff:7f00:1]:${port}/x`);
      res.end();
    };
    const guarded = createGuardedFetch({ isBlocked: (ip) => ip.includes("7f00"), lookup: localLookup as never });
    await expect(guarded(`http://public.test:${port}/`)).rejects.toBeInstanceOf(BlockedAddressError);
    expect(hits).toHaveLength(1);
  });

  it("follows a relative redirect to an allowed destination", async () => {
    handler = (req, res) => {
      if (req.url === "/old") {
        res.statusCode = 301;
        res.setHeader("location", "/new");
        res.end();
      } else res.end("moved");
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    const res = await guarded(`http://feed.test:${port}/old`);
    expect(await res.text()).toBe("moved");
    expect(hits).toEqual([`feed.test:${port} /old`, `feed.test:${port} /new`]);
  });

  it("refuses more than maxRedirects redirects", async () => {
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", `http://feed.test:${port}/loop`);
      res.end();
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    await expect(guarded(`http://feed.test:${port}/loop`)).rejects.toThrow(/redirect/i);
    expect(hits).toHaveLength(6); // the first request plus five hops
  });

  it("refuses a redirect to a non-http scheme", async () => {
    handler = (_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", "file:///etc/passwd");
      res.end();
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    await expect(guarded(`http://feed.test:${port}/`)).rejects.toThrow(/scheme|protocol/i);
  });

  it("refuses a non-http start URL", async () => {
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    await expect(guarded("ftp://feed.test/")).rejects.toThrow(/scheme|protocol/i);
  });

  it("does not route the check through a proxy from the environment", async () => {
    const before = { p: process.env.HTTP_PROXY, h: process.env.HTTPS_PROXY, u: process.env.NODE_USE_ENV_PROXY };
    process.env.HTTP_PROXY = "http://127.0.0.1:9"; // nothing listens there
    process.env.HTTPS_PROXY = "http://127.0.0.1:9";
    process.env.NODE_USE_ENV_PROXY = "1";
    try {
      const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
      expect((await guarded(`http://feed.test:${port}/`)).status).toBe(200);
      expect(hits).toHaveLength(1);
    } finally {
      for (const [k, v] of [["HTTP_PROXY", before.p], ["HTTPS_PROXY", before.h], ["NODE_USE_ENV_PROXY", before.u]] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("honours the abort signal", async () => {
    handler = () => {
      /* never answers */
    };
    const guarded = createGuardedFetch({ isBlocked: () => false, lookup: localLookup as never });
    await expect(guarded(`http://feed.test:${port}/`, { signal: AbortSignal.timeout(100) })).rejects.toThrow();
  });
});
