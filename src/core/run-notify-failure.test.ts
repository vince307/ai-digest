import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs, setRecipientsRow } from "./db/settings";
import { createTransport, type MailConfig } from "./mail/smtp";
import {
  ADVISORY_REASONS,
  CHECK_REASONS_LINE_RE,
  CHECK_SENTENCE,
  DAILY_ALERT_LINE_RE,
  FRIDAY_REASONS_LINE_RE,
  FRIDAY_SENTENCE,
  ORIGIN_MISMATCH_MAX,
  runNotifyFailure,
  type RunNotifyFailureDeps,
} from "./run-notify-failure";

const REPO = resolve(__dirname, "../..");
const USER = "zzuser-7731";
const PASS = "zzpass-Q9x2k";
const FROM = "zzfrom-5521@sender.invalid";
const TO = "zzto-8842@reader.invalid";
const YT = "zzyt-AIza55k31";
const OAUTH = "zzoauth-sk-ant-oat-77x";
const ANTH = "zzanth-sk-ant-api-12q";

interface Fake {
  server: SMTPServer;
  port: number;
  raws: string[];
  rcptReject: boolean;
}
const servers: Fake[] = [];
let dir: string;

async function fakeServer(): Promise<Fake> {
  const raws: string[] = [];
  const fake = { raws, rcptReject: false } as Fake;
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onRcptTo(_a, _s, cb) {
      if (fake.rcptReject) cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, _s, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        raws.push(Buffer.concat(chunks).toString("utf8"));
        cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  fake.server = server;
  fake.port = typeof addr === "object" && addr ? addr.port : 0;
  servers.push(fake);
  return fake;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-notify-"));
});
afterEach(async () => {
  while (servers.length) {
    const s = servers.pop()!;
    await new Promise<void>((ok) => s.server.close(() => ok()));
  }
  rmSync(dir, { recursive: true, force: true });
});

function decodeQp(s: string): string {
  const bytes: number[] = [];
  const t = s.replace(/=\r?\n/g, "");
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) {
      bytes.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...Buffer.from(t[i]!, "utf8"));
  }
  return Buffer.from(bytes).toString("utf8");
}
function decodeWord(h: string): string {
  return h.replace(/(?:=\?UTF-8\?[BQ]\?[^?]*\?=\s*)+/gi, (run) =>
    Buffer.concat(
      [...run.matchAll(/=\?UTF-8\?([BQ])\?([^?]*)\?=/gi)].map((m) =>
        m[1]!.toUpperCase() === "B"
          ? Buffer.from(m[2]!, "base64")
          : Buffer.from(decodeQp(m[2]!.replace(/_/g, " ")), "utf8"),
      ),
    ).toString("utf8"),
  );
}
function splitPart(raw: string) {
  const i = raw.indexOf("\r\n\r\n");
  return { headers: raw.slice(0, i).replace(/\r\n[ \t]+/g, " "), body: raw.slice(i + 4) };
}
function decodeBody(headers: string, body: string): string {
  const enc = /content-transfer-encoding:\s*(\S+)/i.exec(headers)?.[1]?.toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") return decodeQp(body);
  return body;
}
function parse(raw: string) {
  const top = splitPart(raw);
  const subject = decodeWord(/^subject:\s*(.*)$/im.exec(top.headers)?.[1] ?? "");
  const boundary = /boundary="?([^";\s]+)"?/i.exec(top.headers)?.[1];
  const parts = boundary
    ? top.body
        .split(`--${boundary}`)
        .slice(1, -1)
        .map((p) => splitPart(p.replace(/^\r\n/, "")))
    : [top];
  const find = (type: string) => {
    const p = parts.find((x) => new RegExp(`content-type:\\s*${type}`, "i").test(x.headers));
    return p ? decodeBody(p.headers, p.body).replace(/\r\n/g, "\n") : "";
  };
  return { subject, text: find("text/plain"), html: find("text/html"), all: decodeBody(top.headers, top.body) };
}

function envFor(port: number, extra: Record<string, string> = {}): Record<string, string> {
  return {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(port),
    SMTP_USER: USER,
    SMTP_PASS: PASS,
    MAIL_FROM: FROM,
    MAIL_TO: TO,
    YOUTUBE_API_KEY: YT,
    CLAUDE_CODE_OAUTH_TOKEN: OAUTH,
    ...extra,
  };
}

async function notify(
  env: Record<string, string | undefined>,
  args: string[],
  stdin: string,
  over: Partial<RunNotifyFailureDeps> = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runNotifyFailure(
    {
      env,
      transport: (c: MailConfig) => createTransport(c, { tls: { rejectUnauthorized: false }, socketTimeout: 5000 }),
      readStdin: async () => stdin,
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ...over,
    },
    args,
  );
  return { code, out, err, text: [...out, ...err].join("\n") };
}

const DAILY = ["--unit", "ai-digest-daily.service", "--status", "1"];

describe("notify-failure", () => {
  it("mails the journal: Polish subject, first line, escaped HTML <pre>", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, "line one\n<b>boom</b> & more");
    expect(r.code).toBe(0);
    expect(r.out).toContain("notify-failure: sent unit=ai-digest-daily.service");
    expect(fake.raws).toHaveLength(1);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — błąd: ai-digest-daily.service (exit 1)");
    expect(m.text.startsWith("Codzienny run (check-mail → fetch → transcripts → summarise) zakończył się błędem.")).toBe(true);
    expect(m.text).toContain("line one\n<b>boom</b> & more");
    expect(m.html).toContain("<pre");
    expect(m.html).toContain("&lt;b&gt;boom&lt;/b&gt; &amp; more");
    expect(m.html).not.toContain("<b>boom</b>");
  });

  it("a stored digest recipient list never receives the failure notice: MAIL_TO only (S-09)", async () => {
    const fake = await fakeServer();
    setRecipientsRow({ AI_DIGEST_ROOT: dir }, "digest-reader@list.invalid", new Date("2026-11-18T10:00:00Z"));
    closeSettingsDbs();
    const r = await notify(envFor(fake.port, { AI_DIGEST_ROOT: dir }), DAILY, "boom");
    expect(r.code).toBe(0);
    expect(fake.raws[0]).toContain(`To: ${TO}`);
    expect(fake.raws[0]).not.toContain("digest-reader@list.invalid");
  });

  it("the check unit mail is the check alarm: subject with exit status, intro names every check reason (OB-4, OB-33)", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), ["--unit", "ai-digest-check.service", "--status", "1"], "check: week=2026-W46 not built");
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — alarm kontroli (exit 1)");
    expect(m.text.split("\n")[0]).toBe(
      "Kontrola: wydanie digestu nie wyszło, brak udanego codziennego runu od ponad 2 dni, wyłączony timer, kopia zapasowa, portal, baza silnika albo produkcja na starszym obrazie niż ostatnio wdrożony — powody w linii `run: mode=check` poniżej.",
    );
    expect(m.text).toContain("check: week=2026-W46 not built");
  });

  it("a long journal keeps the first three run: lines, then the omission line, then the last 500 (OB-5)", async () => {
    const fake = await fakeServer();
    const lines = [
      "run: mode=daily start",
      "run: mode=daily step=fetch exit=0",
      "run: mode=daily step=transcripts exit=1",
      ...Array.from({ length: 597 }, (_, i) => `entry-${i + 1}`),
    ];
    const r = await notify(envFor(fake.port), DAILY, lines.join("\n"));
    expect(r.code).toBe(0);
    const body = parse(fake.raws[0]!).text.split("\n\n").slice(1).join("\n\n");
    const got = body.split("\n").filter((l) => l !== "");
    expect(got.slice(0, 3)).toEqual(lines.slice(0, 3));
    expect(got[3]).toMatch(/^\(pominięto 97 wcześniejszych linii dziennika\)$/);
    expect(got[4]).toBe("entry-98");
    expect(got.at(-1)).toBe("entry-597");
    expect(got).toHaveLength(3 + 1 + 500);
  });

  it("a long journal keeps every run: line of the dropped head, also between engine lines (plan: up to 50)", async () => {
    const fake = await fakeServer();
    const lines = [
      "run: mode=daily app_tag=x start",
      "check-mail: ok host=***",
      "run: mode=daily step=check-mail exit=0 seconds=1",
      ...Array.from({ length: 10 }, (_, i) => `fetch-${i + 1}`),
      "run: mode=daily step=fetch exit=0 seconds=9",
      ...Array.from({ length: 586 }, (_, i) => `entry-${i + 1}`),
    ];
    const r = await notify(envFor(fake.port), DAILY, lines.join("\n"));
    expect(r.code).toBe(0);
    const body = parse(fake.raws[0]!).text.split("\n\n").slice(1).join("\n\n");
    const got = body.split("\n").filter((l) => l !== "");
    expect(got.slice(0, 3)).toEqual([lines[0], lines[2], lines[13]]);
    expect(got[3]).toMatch(/^\(pominięto 97 wcześniejszych linii dziennika\)$/);
    expect(got.at(-1)).toBe("entry-586");
    expect(got).toHaveLength(3 + 1 + 500);
  });

  it("URL userinfo in the journal is scrubbed although it is no env value (#13c)", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, "fetch https://zzuser9:zzsecret9@example.invalid/x failed");
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    const seen = [m.subject, m.text, m.html, m.all, r.text].join("\n");
    expect(seen).not.toContain("zzsecret9");
    expect(seen).not.toContain("zzuser9");
    expect(m.text).toContain("https://***@example.invalid/x failed");
  });

  it("no secret value reaches the message or any output line", async () => {
    const fake = await fakeServer();
    const body = [`pass ${PASS}`, `user ${USER}`, `yt ${YT}`, `oauth ${OAUTH}`, `anth ${ANTH}`].join("\n");
    const r = await notify(envFor(fake.port, { ANTHROPIC_API_KEY: ANTH }), DAILY, body);
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    const seen = [m.subject, m.text, m.html, m.all, r.text].join("\n");
    for (const v of [PASS, USER, YT, OAUTH, ANTH]) expect(seen).not.toContain(v);
    expect(m.text).toContain("***");
  });

  it("a mail value inside a longer secret never leaves a fragment of that secret (one pass, longest first)", async () => {
    const fake = await fakeServer();
    const token = `zzhead-${USER}-zztail-91x`;
    const r = await notify(envFor(fake.port, { CLAUDE_CODE_OAUTH_TOKEN: token }), DAILY, `oauth ${token}`);
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    const seen = [m.subject, m.text, m.html, m.all, r.text].join("\n");
    for (const v of ["zzhead-", "-zztail-91x", USER]) expect(seen).not.toContain(v);
  });

  it("a very long journal line is cut, so one line cannot blow the mail size", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, `short\n${"x".repeat(50_000)}`);
    expect(r.code).toBe(0);
    const t = parse(fake.raws[0]!).text;
    expect(t).toContain("short\n");
    expect(t).not.toContain("x".repeat(2_001));
    expect(t).toContain("x".repeat(2_000));
    expect(t).toMatch(/obcięto 48000 znaków/);
  });

  it("empty stdin still sends, saying the journal is empty", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, "");
    expect(r.code).toBe(0);
    expect(parse(fake.raws[0]!).text).toContain("(brak wpisów w dzienniku)");
  });

  it("a body over 500 lines keeps the last 500 and says how many were cut", async () => {
    const fake = await fakeServer();
    const lines = Array.from({ length: 520 }, (_, i) => `entry-${i + 1}`);
    const r = await notify(envFor(fake.port), DAILY, lines.join("\n"));
    expect(r.code).toBe(0);
    const t = parse(fake.raws[0]!).text;
    expect(t).not.toContain("entry-20\n");
    expect(t).toContain("entry-21\n");
    expect(t).toContain("entry-520");
    expect(t).toMatch(/pominięto 20 /);
  });

  it("a bad unit or a missing flag exits 2 and sends nothing", async () => {
    const fake = await fakeServer();
    for (const args of [
      ["--unit", "sshd.service", "--status", "1"],
      ["--unit", "ai-digest-daily.service;rm", "--status", "1"],
      ["--unit", "ai-digest-daily.service"],
      ["--status", "1"],
      [],
    ]) {
      const r = await notify(envFor(fake.port), args, "x");
      expect(r.code).toBe(2);
    }
    expect(fake.raws).toHaveLength(0);
  });

  it("a missing SMTP_HOST exits 2 naming the variable", async () => {
    const env = envFor(1);
    delete (env as Record<string, string | undefined>).SMTP_HOST;
    const r = await notify(env, DAILY, "x");
    expect(r.code).toBe(2);
    expect(r.text).toContain("SMTP_HOST");
  });

  it("a refused recipient exits 1 with a failed line", async () => {
    const fake = await fakeServer();
    fake.rcptReject = true;
    const r = await notify(envFor(fake.port), DAILY, "x");
    expect(r.code).toBe(1);
    expect(r.err.join("\n")).toMatch(/^notify-failure: failed /m);
    expect(r.text).not.toContain(PASS);
  });
});

describe("real entry point under tsx", () => {
  it("exits 2 naming SMTP_HOST when the variables are absent", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) delete env[n];
    const r = spawnSync(
      join(REPO, "node_modules/.bin/tsx"),
      [join(REPO, "src/core/cli.ts"), "notify-failure", "--unit", "ai-digest-daily.service", "--status", "1"],
      { cwd: dir, env, encoding: "utf8", input: "journal" },
    );
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("SMTP_HOST");
  }, 60_000);
});

const DAILY2 = ["--unit", "ai-digest-daily.service", "--status", "2"];
const FRIDAY = ["--unit", "ai-digest-friday.service", "--status", "1"];
const dailyAlert = (reasons: string) => `run: mode=daily alert=yes reasons=${reasons}`;

describe("reason-aware failure mail (OB-221, OB-215)", () => {
  it("an advisory-only daily alarm (status 2) is a warning, not a failed run: subject, intro, one sentence per token", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY2, `engine line\n${dailyAlert("settings-store,pull-stamp")}`);
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: settings-store, pull-stamp (dzienny run wykonany)");
    expect(m.text).toContain("Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.");
    expect(m.text).toContain("summarise użył promptu i modelu z obrazu");
    expect(m.text).toContain("Urządzenie domowe nie pobrało kopii od ponad 30 h");
    expect(m.text).not.toContain("zakończył się błędem");
    expect(m.text).toContain(dailyAlert("settings-store,pull-stamp"));
  });

  it("one token gives only its own sentence", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("pull-stamp"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: pull-stamp (dzienny run wykonany)");
    expect(m.text).toContain("Urządzenie domowe nie pobrało kopii");
    expect(m.text).not.toContain("summarise użył promptu");
  });

  it.each([
    ["a mixed set", DAILY2, dailyAlert("settings-store,fetch")],
    ["status 3", ["--unit", "ai-digest-daily.service", "--status", "3"], dailyAlert("settings-store")],
    ["status 1", DAILY, dailyAlert("settings-store")],
    ["no alert line", DAILY2, "run: mode=daily exit=2"],
    ["an unknown token only", DAILY2, dailyAlert("zzz-other")],
  ])("%s keeps the error subject", async (_n, args, journal) => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), args, journal);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe(`AI Digest — błąd: ai-digest-daily.service (exit ${args[3]})`);
    expect(m.text).toContain("zakończył się błędem");
  });

  it("another unit never gets the advisory subject", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), ["--unit", "ai-digest-friday.service", "--status", "2"], dailyAlert("pull-stamp"));
    expect(parse(fake.raws[0]!).subject).toBe("AI Digest — błąd: ai-digest-friday.service (exit 2)");
  });

  it("the last alert line wins", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, `${dailyAlert("settings-store")}\n${dailyAlert("fetch")}`);
    expect(parse(fake.raws[0]!).subject).toBe("AI Digest — błąd: ai-digest-daily.service (exit 2)");
    const fake2 = await fakeServer();
    await notify(envFor(fake2.port), DAILY2, `${dailyAlert("fetch")}\n${dailyAlert("pull-stamp")}`);
    expect(parse(fake2.raws[0]!).subject).toBe("AI Digest — ostrzeżenie: pull-stamp (dzienny run wykonany)");
  });

  it("the subject carries only regex-matched tokens: journal text never reaches it", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, `${dailyAlert("pull-stamp")} secret=abc\nrun: mode=daily alert=yes reasons=pull-stamp`);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: pull-stamp (dzienny run wykonany)");
    expect(m.subject).not.toContain("secret");
  });

  it("the check unit subject is unchanged", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), ["--unit", "ai-digest-check.service", "--status", "2"], dailyAlert("pull-stamp"));
    expect(parse(fake.raws[0]!).subject).toBe("AI Digest — alarm kontroli (exit 2)");
  });

  it("a Friday journal with the new wrapper line adds one sentence per known token", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, "run: mode=friday alert=yes reasons=recipients-store,recipients-rejected,zzz\nrun: mode=friday exit=1");
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — błąd: ai-digest-friday.service (exit 1)");
    expect(m.text).toContain("Piątkowy run (build-digest → send) zakończył się błędem.");
    expect(m.text).toContain("send wysłał digest na MAIL_TO, bo zapisana lista adresów jest nieczytelna");
    expect(m.text).toContain("Serwer odrzucił adres wysłanego wydania");
    expect(m.text).not.toContain("zzz\n\n");
  });

  it("a Tuesday unit gets its own intro and the Friday reason sentences from its own wrapper line", async () => {
    const fake = await fakeServer();
    await notify(
      envFor(fake.port),
      ["--unit", "ai-digest-tuesday.service", "--status", "1"],
      "run: mode=tuesday alert=yes reasons=recipients-rejected,digest-skipped\nrun: mode=tuesday exit=1",
    );
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — błąd: ai-digest-tuesday.service (exit 1)");
    expect(m.text).toContain("Wtorkowy run (build-digest → send) zakończył się błędem.");
    expect(m.text).toContain("Serwer odrzucił adres wysłanego wydania");
    expect(m.text).toContain("build-digest pominął pozycję");
    expect(m.text).not.toContain("Piątkowy");
  });

  it("the list unit gets its own intro: the owner's edition already went out", async () => {
    const fake = await fakeServer();
    await notify(
      envFor(fake.port),
      ["--unit", "ai-digest-newsletter.service", "--status", "1"],
      "newsletter: send edition=2026-W49-5 subscribers=3 sent=1 rejected=0 uncertain=0 held=0 gone=0 left=2 stopped=conn",
    );
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — błąd: ai-digest-newsletter.service (exit 1)");
    expect(m.text).toContain("Wysyłka wydania do subskrybentów zakończyła się błędem.");
    expect(m.text).toContain("Twój mail wydania wyszedł wcześniej");
    expect(m.text).toContain("po liście z 06:00 ponowi ją przebieg 07:30");
    expect(m.text).toContain("w ciągu 36 h od wysłania wydania");
    expect(m.text).toContain("ile adresów zostało — następne uruchomienie wznowi wysyłkę: po liście");
    expect(m.text).not.toContain("Piątkowy");
    expect(m.text).not.toContain("Jednostka ai-digest-newsletter.service");
  });

  it("the Friday reasons line matches the Tuesday mode as well", () => {
    expect(FRIDAY_REASONS_LINE_RE.test("run: mode=tuesday alert=yes reasons=recipients-store")).toBe(true);
    expect(FRIDAY_REASONS_LINE_RE.test("run: mode=tuesday alert=no")).toBe(true);
    expect(FRIDAY_REASONS_LINE_RE.test("run: mode=wednesday alert=no")).toBe(false);
  });

  it("recipients-ignored adds its sentence (DESIGN-GAP)", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, "run: mode=friday alert=yes reasons=recipients-ignored\nrun: mode=friday exit=1");
    const m = parse(fake.raws[0]!);
    expect(m.text).toContain("send nie wypisał listy odbiorców (obraz sprzed listy adresów?) — digest mógł pójść tylko na MAIL_TO;");
    expect(m.text).toContain("wyślij `send <wydanie>` po powrocie na bieżący obraz.");
  });

  it("a Friday journal from the previous wrapper (no line) or with only unknown tokens keeps today's intro", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, "send: week=2026-W47 failed\nrun: mode=friday exit=1");
    const m = parse(fake.raws[0]!);
    expect(m.text.split("\n")[0]).toBe("Piątkowy run (build-digest → send) zakończył się błędem.");
    expect(m.text).not.toContain("MAIL_TO, bo");
    const fake2 = await fakeServer();
    await notify(envFor(fake2.port), FRIDAY, "run: mode=friday alert=yes reasons=zzz");
    expect(parse(fake2.raws[0]!).text).not.toContain("MAIL_TO, bo");
  });

  it("previous-wrapper daily journal (alert line printed, no Friday line) already gives the advisory mail", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, "summarise: 1 videos waiting settings=unreadable | SqliteError SQLITE_NOTADB\nrun: mode=daily alert=yes reasons=settings-store\nrun: mode=daily exit=2");
    expect(parse(fake.raws[0]!).subject).toBe("AI Digest — ostrzeżenie: settings-store (dzienny run wykonany)");
  });

  it("the line patterns accept what the wrapper prints and nothing looser", () => {
    expect(DAILY_ALERT_LINE_RE.test("run: mode=daily alert=yes reasons=settings-store,pull-stamp")).toBe(true);
    expect(DAILY_ALERT_LINE_RE.test("run: mode=daily alert=no")).toBe(false);
    expect(DAILY_ALERT_LINE_RE.test("run: mode=daily alert=yes reasons=Bad")).toBe(false);
    for (const l of [
      "run: mode=friday alert=yes reasons=recipients-store",
      "run: mode=friday alert=no reasons=recipients-store",
      "run: mode=friday alert=yes",
      "run: mode=friday alert=no",
    ])
      expect(FRIDAY_REASONS_LINE_RE.test(l), l).toBe(true);
    expect(FRIDAY_REASONS_LINE_RE.test("run: mode=friday exit=1")).toBe(false);
    expect(FRIDAY_REASONS_LINE_RE.test("run: mode=friday alert=maybe")).toBe(false);
  });

  it("settings-lost is advisory: warning subject and its own sentence", async () => {
    expect(ADVISORY_REASONS).toContain("settings-lost");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("settings-lost"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: settings-lost (dzienny run wykonany)");
    expect(m.text).toContain("settings-configured");
  });

  it("verdict-skew and summarise-exhausted are advisory: both sentences under the advisory intro", async () => {
    expect(ADVISORY_REASONS).toContain("verdict-skew");
    expect(ADVISORY_REASONS).toContain("summarise-exhausted");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("verdict-skew,summarise-exhausted"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: verdict-skew, summarise-exhausted (dzienny run wykonany)");
    expect(m.text).toContain("Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.");
    expect(m.text).toContain("Wszystkie streszczenia filmów z ostatnich 7 dni (co najmniej 8) dostały ten sam werdykt");
    expect(m.text).toContain("`summarise: … recent_watch=`");
    expect(m.text).toContain("digest i tak pokazuje jedną pozycję w sekcji „⭐ Wybór automatyczny”.");
    expect(m.text).not.toContain("planowana");
    expect(m.text).toContain("wyczerpała limit prób streszczenia");
  });

  it("digest-skipped adds its Friday sentence (DESIGN-GAP)", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, "run: mode=friday alert=yes reasons=digest-skipped\nrun: mode=friday exit=1");
    const m = parse(fake.raws[0]!);
    expect(m.text).toContain("build-digest pominął pozycję z nieczytelnym streszczeniem (linie `item=… skipped`); digest wyszedł bez niej.");
  });

  it.each([
    ["build-failed", "build-digest nie zbudował wydania (exit ≥ 2)"],
    ["send-not-built", "send nie znalazł zbudowanego wydania"],
    ["send-error", "send nie mógł zacząć wysyłki albo przerwał ją błędem"],
    ["edition-uncertain", "Wydanie (bieżące lub wcześniejsze) ma niepotwierdzoną wysyłkę (`uncertain:`); sprawdź skrzynkę: jeśli mail doszedł, `send --confirm <wydanie>`, jeśli nie, `send <wydanie>` (runbook § 7). Po `send --confirm` albo ręcznym `send` uruchom listę w ciągu 36 h: `systemctl start ai-digest-newsletter.service` (runbook § 15)."],
    ["edition-orphaned", "Tydzień jest oznaczony jako wysłany we wtorek"],
    ["newsletter-start", "Jednostka wysyłki wydania do subskrybentów"],
  ])("%s adds its Friday sentence (DESIGN-GAP)", async (reason, sentence) => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, `run: mode=friday alert=yes reasons=${reason}\nrun: mode=friday exit=1`);
    expect(parse(fake.raws[0]!).text).toContain(sentence);
  });

  it("newsletter-start adds its sentence to a Tuesday alarm too", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), ["--unit", "ai-digest-tuesday.service", "--status", "1"], "run: mode=tuesday alert=yes reasons=newsletter-start\nrun: mode=tuesday exit=1");
    expect(parse(fake.raws[0]!).text).toContain("ai-digest-newsletter.service");
  });

  it("edition-orphaned names the Tuesday send and the restore, and no longer claims a Tuesday file (plan review F1)", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, "run: mode=friday alert=yes reasons=edition-orphaned\nrun: mode=friday exit=1");
    const t = parse(fake.raws[0]!).text;
    expect(t).toContain("w root/data/editions.db nie ma jego wierszy");
    expect(t).toContain("po odtworzeniu kopii");
    expect(t).toContain("runbook § 7");
    expect(t).not.toContain("Tydzień ma plik wtorkowego wydania");
  });

  it("portal-errors is advisory: warning subject, its own sentence, no address or host in it", async () => {
    expect(ADVISORY_REASONS).toContain("portal-errors");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("portal-errors"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: portal-errors (dzienny run wykonany)");
    expect(m.text).toContain("run: mode=daily portal_errors=");
    expect(m.text).toContain("ssh ad-ops runs");
  });

  describe("portal-errors names the failing door (OB-411)", () => {
    const FIELDS = (door: string, origin: string) =>
      `run: mode=daily portal_errors=3 client_owner=0 skew=0 capped=0 thumb=0 faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=1 dropped=0 door_failed=${door} origin_mismatch=${origin}`;
    const D = "wypis z newslettera nie przeszedł";
    const O = "porównaj `PORTAL_PUBLIC_URL` w portal.env";
    const textFor = async (line: string) => {
      const fake = await fakeServer();
      await notify(envFor(fake.port), DAILY2, `${line}\n${dailyAlert("portal-errors")}`);
      return parse(fake.raws[0]!).text;
    };
    it("door_failed above 0 adds clause D after the base sentence only", async () => {
      const t = await textFor(FIELDS("1", "0"));
      expect(t).toContain("szczegóły: `ssh ad-ops runs`, runbook § 16. `door_failed=` powyżej 0");
      expect(t).toContain(D);
      expect(t).toContain("`tester_request=failed|uncertain`");
      expect(t).toContain("link demo mógł nie dotrzeć (`demo_request=failed`");
      expect(t).toContain("`newsletter_unsubscribe=busy via=one_click`");
      expect(t).toContain("dostawca poczty ponowił wypis i nic nie zginęło");
      expect(t).not.toContain(O);
    });
    it("origin_mismatch at the threshold (3) adds clause O only, with the two-form text", async () => {
      const t = await textFor(FIELDS("0", "3"));
      expect(t).toContain(O);
      expect(t).toContain("`reason=origin cause=mismatch`");
      expect(t).toContain("co najmniej 3");
      expect(t).toContain("formularz zapisu, prośby testera lub demo odrzucił w ciągu doby");
      expect(t).not.toContain("potwierdzenie lub wypis z linku w mailu");
      expect(t).not.toContain(D);
    });
    it("origin_mismatch below the threshold (2) adds no clause O; with door_failed=1 only D", async () => {
      const t = await textFor(FIELDS("1", "2"));
      expect(t).toContain(D);
      expect(t).not.toContain(O);
      expect(await textFor(FIELDS("0", "2"))).not.toContain(O);
    });
    it("ORIGIN_MISMATCH_MAX equals the wrapper's PORTAL_ORIGIN_MISMATCH_MAX", () => {
      const sh = readFileSync(join(REPO, "deploy/systemd/ai-digest-run.sh"), "utf8");
      const m = /^PORTAL_ORIGIN_MISMATCH_MAX=(\d+)$/m.exec(sh);
      expect(m).not.toBeNull();
      expect(ORIGIN_MISMATCH_MAX).toBe(Number(m![1]));
      expect(ORIGIN_MISMATCH_MAX).toBe(3);
    });
    it("both at threshold add D then O", async () => {
      const t = await textFor(FIELDS("1", "3"));
      expect(t.indexOf(D)).toBeGreaterThan(-1);
      expect(t.indexOf(O)).toBeGreaterThan(t.indexOf(D));
    });
    it.each([
      ["zeros", FIELDS("0", "0")],
      ["unknown", "run: mode=daily portal_errors=unknown"],
      ["thirteen fields", "run: mode=daily portal_errors=3 client_owner=0 skew=0 capped=0 thumb=0 faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=1 dropped=0 door_failed=0"],
    ])("%s adds no clause", async (_n, line) => {
      const t = await textFor(line);
      expect(t).toContain("runbook § 16.");
      expect(t).not.toContain(D);
      expect(t).not.toContain(O);
    });
    it("reads the LAST daily line, not the first", async () => {
      const t = await textFor(`${FIELDS("0", "0")}\n${FIELDS("1", "0")}`);
      expect(t).toContain(D);
      const u = await textFor(`${FIELDS("1", "0")}\n${FIELDS("0", "0")}`);
      expect(u).not.toContain(D);
    });
  });

  it("stamp-failed is advisory: warning subject and its own sentence", async () => {
    expect(ADVISORY_REASONS).toContain("stamp-failed");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("stamp-failed"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: stamp-failed (dzienny run wykonany)");
    expect(m.text).toContain("Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`)");
  });

  it("systemctl-unknown carries the widened sentence the owner accepted on 2026-11-25 (row 1.10), byte for byte", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("systemctl-unknown"));
    const m = parse(fake.raws[0]!);
    expect(m.text).toContain(
      "systemctl nie odpowiedział o stanie timera lub jednostki (linia z `unknown`) — stan timerów, portalu, kopii albo ręcznego przebiegu nieznany.",
    );
  });

  it("guardian-timer is advisory: warning subject and its own sentence", async () => {
    expect(ADVISORY_REASONS).toContain("guardian-timer");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("guardian-timer"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: guardian-timer (dzienny run wykonany)");
    expect(m.text).toContain("Timer kontroli (`ai-digest-check.timer`) albo piątkowego lub wtorkowego runu nie jest włączony i aktywny");
  });

  it("demo-prune is advisory: warning subject and its own sentence", async () => {
    expect(ADVISORY_REASONS).toContain("demo-prune");
    const fake = await fakeServer();
    await notify(envFor(fake.port), DAILY2, dailyAlert("demo-prune"));
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — ostrzeżenie: demo-prune (dzienny run wykonany)");
    expect(m.text).toContain("Dzienne czyszczenie kontaktów demo (`demo prune`) nie powiodło się");
  });

  it("the bash advisory set equals ADVISORY_REASONS (the row reads the real script)", () => {
    const script = readFileSync(join(REPO, "deploy/systemd/ai-digest-run.sh"), "utf8");
    const m = /only_advisory_reasons\(\) \{[\s\S]*?case "\$r" in\s*\n\s*([a-z0-9 |-]+?)\) ;;/.exec(script);
    expect(m, "case pattern found").not.toBeNull();
    const set = m![1]!.split("|").map((t) => t.trim()).sort();
    expect(set).toEqual([...ADVISORY_REASONS].sort());
  });
});

describe("check mail: the reasons line (daily-guardian OB-249)", () => {
  const CHECK = ["--unit", "ai-digest-check.service", "--status", "1"];
  const PLAIN =
    "Kontrola: wydanie digestu nie wyszło, brak udanego codziennego runu od ponad 2 dni, wyłączony timer, kopia zapasowa, portal, baza silnika albo produkcja na starszym obrazie niż ostatnio wdrożony — powody w linii `run: mode=check` poniżej.";

  it("the line pattern accepts what the check prints and nothing looser", () => {
    for (const l of [
      "run: mode=check alert=yes reasons=daily-stamp,portal",
      "run: mode=check alert=yes reasons=check-sent-exit1",
      "run: mode=check alert=no",
    ])
      expect(CHECK_REASONS_LINE_RE.test(l), l).toBe(true);
    expect(CHECK_REASONS_LINE_RE.test("run: mode=check alert=yes reasons=daily-stamp trailing")).toBe(false);
    expect(CHECK_REASONS_LINE_RE.test("run: mode=check alert=maybe")).toBe(false);
    expect(CHECK_REASONS_LINE_RE.test("run: mode=check alert=yes reasons=Bad")).toBe(false);
    expect(CHECK_REASONS_LINE_RE.test("run: mode=friday alert=no")).toBe(false);
  });

  it("with the reasons line the intro ends „Powody: daily-stamp, portal.”; the subject is unchanged", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check app_tag=x start\nrun: mode=check alert=yes reasons=daily-stamp,portal\nrun: mode=check exit=1");
    const m = parse(fake.raws[0]!);
    expect(m.text.split("\n")[0]).toBe(`${PLAIN} Powody: daily-stamp, portal.`);
    expect(m.subject).toBe("AI Digest — alarm kontroli (exit 1)");
  });

  it("an edition-orphaned reason appends the check's own sentence, not the Friday one; other tokens add none", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=daily-stamp,edition-orphaned");
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=daily-stamp,portal");
    const first = parse(fake.raws[0]!).text.split("\n")[0];
    expect(first).toBe(`${PLAIN} Powody: daily-stamp, edition-orphaned. ${CHECK_SENTENCE["edition-orphaned"]}`);
    expect(first).not.toContain(FRIDAY_SENTENCE["edition-orphaned"]);
    expect(parse(fake.raws[1]!).text.split("\n")[0]).toBe(`${PLAIN} Powody: daily-stamp, portal.`);
  });

  it("a newsletter-missing reason appends its sentence with the manual start command", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=newsletter-missing");
    const first = parse(fake.raws[0]!).text.split("\n")[0];
    expect(first).toBe(`${PLAIN} Powody: newsletter-missing. ${CHECK_SENTENCE["newsletter-missing"]}`);
    expect(first).toContain("systemctl start ai-digest-newsletter.service");
  });

  it("a newsletter-partial reason appends its sentence with both reasons and the manual start command", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=newsletter-partial");
    const first = parse(fake.raws[0]!).text.split("\n")[0];
    expect(first).toBe(`${PLAIN} Powody: newsletter-partial. ${CHECK_SENTENCE["newsletter-partial"]}`);
    expect(first).toContain("reason=left");
    expect(first).toContain("reason=started");
    expect(first).toContain("systemctl start ai-digest-newsletter.service");
  });

  it("a demo-db reason appends its sentence naming the check line, the status key and the runbook", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=demo-db");
    const first = parse(fake.raws[0]!).text.split("\n")[0];
    expect(first).toBe(`${PLAIN} Powody: demo-db. ${CHECK_SENTENCE["demo-db"]}`);
    expect(first).toContain("run: mode=check demo_db=");
    expect(first).toContain("portal_demo_db=");
    expect(first).toContain("runbook § 16");
  });

  it("a portal-url reason appends its sentence", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=yes reasons=portal-url");
    const first = parse(fake.raws[0]!).text.split("\n")[0];
    expect(first).toBe(`${PLAIN} Powody: portal-url. ${CHECK_SENTENCE["portal-url"]}`);
    expect(first).toContain("PORTAL_PUBLIC_URL");
  });

  it.each(["send-error", "send-not-built"])("%s tells the owner how to start the list after a manual send", async (reason) => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), FRIDAY, `run: mode=friday alert=yes reasons=${reason}\nrun: mode=friday exit=1`);
    expect(parse(fake.raws[0]!).text).toContain("Po ręcznym `send` uruchom listę: `systemctl start ai-digest-newsletter.service` (runbook § 15).");
  });

  it("without the line, or with alert=no, the intro is unchanged", async () => {
    const fake = await fakeServer();
    await notify(envFor(fake.port), CHECK, "run: mode=check app_tag=x start");
    await notify(envFor(fake.port), CHECK, "run: mode=check alert=no");
    expect(parse(fake.raws[0]!).text.split("\n")[0]).toBe(PLAIN);
    expect(parse(fake.raws[1]!).text.split("\n")[0]).toBe(PLAIN);
  });

  it("a reasons line in the dropped head of a long journal is still read", async () => {
    const fake = await fakeServer();
    const filler = Array.from({ length: 700 }, (_, i) => `engine line ${i}`).join("\n");
    await notify(envFor(fake.port), CHECK, `run: mode=check alert=yes reasons=older-image\n${filler}`);
    expect(parse(fake.raws[0]!).text.split("\n")[0]).toBe(`${PLAIN} Powody: older-image.`);
  });
});
