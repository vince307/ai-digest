import { SMTPServer } from "smtp-server";

export interface Sink {
  server: SMTPServer;
  port: number;
  /** Raw message sources, one per accepted message. */
  sources: string[];
  rcpt: string[][];
  close(): Promise<void>;
}

/** An in-process SMTP server that refuses recipients starting with `zzreject`. */
export async function startSink(opts: { onMailFrom?: boolean } = {}): Promise<Sink> {
  const sources: string[] = [];
  const rcpt: string[][] = [];
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onMailFrom(_a, _s, cb) {
      if (opts.onMailFrom) cb(Object.assign(new Error("550 sender refused"), { responseCode: 550 }));
      else cb();
    },
    onRcptTo(a, _s, cb) {
      if (a.address.startsWith("zzreject")) cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        sources.push(Buffer.concat(chunks).toString("utf8"));
        rcpt.push(session.envelope.rcptTo.map((r) => r.address));
        cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return { server, port, sources, rcpt, close: () => new Promise<void>((ok) => server.close(() => ok())) };
}

/** The invitation token in a raw (quoted-printable) message source. */
export function tokenOf(source: string): string | null {
  const flat = source.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
  return /\/login\/verify\?token=([A-Za-z0-9_-]+)/.exec(flat)?.[1] ?? null;
}
