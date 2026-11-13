// Forced command `ad-backup` (pull account of the home device), spawned through /bin/bash with a stub `logger`.
// The store and the state dir are temp dirs, reachable only under AD_BACKUP_DRY_RUN=1 (sshd's ForceCommand cannot set it).
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const SHIM = resolve("deploy/ops/ad-backup");
const OLD = "ai-digest-20261110T023000Z";
const NEW = "ai-digest-20261112T023000Z";

let dir: string;
let store: string;
let state: string;
let stubBin: string;
let log: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ad-backup-test-"));
  store = join(dir, "backups");
  state = join(dir, "state");
  stubBin = join(dir, "bin");
  log = join(dir, "stub.log");
  mkdirSync(stubBin);
  writeFileSync(join(stubBin, "logger"), '#!/bin/bash\necho "LOGGER $*" >>"$STUB_LOG"\n');
  chmodSync(join(stubBin, "logger"), 0o755);
});
beforeEach(() => {
  rmSync(store, { recursive: true, force: true });
  rmSync(state, { recursive: true, force: true });
  mkdirSync(store);
  mkdirSync(state);
  writeFileSync(log, "");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function snapshot(name: string, files: Record<string, string> = { "SHA256SUMS": "sums\n", "ai-digest.db": "db " + name }) {
  mkdirSync(join(store, name, "data"), { recursive: true });
  for (const [f, body] of Object.entries(files)) writeFileSync(join(store, name, f), body);
}

function shim(command: string | undefined, env: Record<string, string> = {}) {
  const e: Record<string, string> = {
    PATH: `${stubBin}:${process.env.PATH}`,
    STUB_LOG: log,
    AD_BACKUP_DRY_RUN: "1",
    AD_BACKUP_STORE: store,
    AD_BACKUP_STATE: state,
    ...env,
  };
  if (command !== undefined) e.SSH_ORIGINAL_COMMAND = command;
  const r = spawnSync("/bin/bash", [SHIM], { encoding: "utf8", env: e as unknown as NodeJS.ProcessEnv, timeout: 30000 });
  return { code: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
}

function tarList(command: string) {
  const r = spawnSync("/bin/bash", ["-c", `/bin/bash ${SHIM} | tar -t`], {
    encoding: "utf8",
    env: {
      PATH: `${stubBin}:${process.env.PATH}`,
      STUB_LOG: log,
      AD_BACKUP_DRY_RUN: "1",
      AD_BACKUP_STORE: store,
      AD_BACKUP_STATE: state,
      SSH_ORIGINAL_COMMAND: command,
    } as unknown as NodeJS.ProcessEnv,
    timeout: 30000,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("ad-backup list", () => {
  it("prints valid snapshot names oldest first and skips everything else", () => {
    snapshot(NEW);
    snapshot(OLD);
    mkdirSync(join(store, ".partial.abc"));
    mkdirSync(join(store, "ai-digest-notes"));
    writeFileSync(join(store, "ai-digest-20261111T023000Z"), "a file, not a directory");
    symlinkSync(join(store, OLD), join(store, "ai-digest-20261109T023000Z"));
    const r = shim("list");
    expect(r.code).toBe(0);
    expect(r.out).toBe(`${OLD}\n${NEW}\n`);
  });

  it("prints nothing and exits 0 for an empty store", () => {
    const r = shim("list");
    expect(r.code).toBe(0);
    expect(r.out).toBe("");
  });

  it("exits 3 when the store is missing", () => {
    rmSync(store, { recursive: true });
    expect(shim("list").code).toBe(3);
  });
});

describe("ad-backup get", () => {
  it("streams a tar of exactly that snapshot directory", () => {
    snapshot(OLD);
    snapshot(NEW);
    const r = tarList(`get ${OLD}`);
    expect(r.code).toBe(0);
    const names = r.out.split("\n").filter(Boolean);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((n) => n === `${OLD}/` || n.startsWith(`${OLD}/`))).toBe(true);
    expect(names).toContain(`${OLD}/ai-digest.db`);
    expect(names).toContain(`${OLD}/SHA256SUMS`);
    expect(r.out).not.toContain(NEW);
  });

  it("exits 2 for a snapshot that does not exist, without streaming anything", () => {
    const r = shim(`get ${NEW}`);
    expect(r.code).toBe(2);
    expect(r.out).toBe("");
  });

  it("refuses a snapshot name that is a symlink", () => {
    snapshot(OLD);
    symlinkSync(join(store, OLD), join(store, NEW));
    const r = shim(`get ${NEW}`);
    expect(r.code).toBe(2);
    expect(r.out).toBe("");
  });

  it.each([
    ["traversal", "get ../x"],
    ["traversal in the name", `get ${OLD}/../${NEW}`],
    ["nested path", `get ${OLD}/data`],
    ["absolute path", "get /etc/passwd"],
    ["dot-dot only", "get .."],
    ["dot only", "get ."],
    ["no name", "get"],
    ["extra word", `get ${OLD} extra`],
    ["bad shape", "get ai-digest-2026"],
    ["lowercase marker", "get ai-digest-20261110t023000z"],
    ["trailing garbage", `get ${OLD}x`],
    ["option-like", "get -h"],
    ["semicolon", `get ${OLD}; id`],
    ["command substitution", `get $(id)`],
    ["backtick", "get `id`"],
    ["pipe", `get ${OLD} | cat`],
    ["glob", "get ai-digest-*"],
    ["quote", `get "${OLD}"`],
    ["newline", `get ${OLD}\nid`],
    ["tab", `get\t${OLD}`],
  ])("rejects %s with exit 2 and a logger line", (_why, cmd) => {
    snapshot(OLD);
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.out).toBe("");
    expect(r.log).toContain("LOGGER -t ad-backup");
    expect(r.log).toContain("rejected");
  });
});

describe("ad-backup ack", () => {
  const stamp = () => join(state, "last-pull");

  it("writes one epoch line atomically for an existing snapshot", () => {
    snapshot(OLD);
    const before = Math.floor(Date.now() / 1000);
    const r = shim(`ack ${OLD}`);
    expect(r.code).toBe(0);
    const body = readFileSync(stamp(), "utf8");
    expect(body).toMatch(/^[0-9]{10}\n$/);
    expect(Number(body)).toBeGreaterThanOrEqual(before - 1);
    expect(Number(body)).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) + 1);
    expect(readdirSync(state)).toEqual(["last-pull"]);
    expect(statSync(stamp()).mode & 0o044).not.toBe(0);
  });

  it("exits 2 for an absent snapshot and leaves the stamp unchanged", () => {
    snapshot(OLD);
    writeFileSync(stamp(), "1700000000\n");
    const r = shim(`ack ${NEW}`);
    expect(r.code).toBe(2);
    expect(readFileSync(stamp(), "utf8")).toBe("1700000000\n");
  });

  it("does not create a stamp for an absent snapshot", () => {
    expect(shim(`ack ${NEW}`).code).toBe(2);
    expect(existsSync(stamp())).toBe(false);
  });

  it.each([
    ["traversal", "ack ../x"],
    ["absolute", "ack /etc/passwd"],
    ["no name", "ack"],
    ["extra word", `ack ${OLD} ${NEW}`],
    ["metacharacter", `ack ${OLD};id`],
    ["bad shape", "ack latest"],
  ])("rejects %s with exit 2, a logger line and no stamp", (_why, cmd) => {
    snapshot(OLD);
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.log).toContain("rejected");
    expect(existsSync(stamp())).toBe(false);
  });

  it("exits 3 when the store is missing", () => {
    rmSync(store, { recursive: true });
    expect(shim(`ack ${OLD}`).code).toBe(3);
  });
});

describe("ad-backup help and refusals", () => {
  it("help lists the three verbs", () => {
    const r = shim("help");
    expect(r.code).toBe(0);
    for (const verb of ["list", "get <name>", "ack <name>"]) expect(r.out).toContain(verb);
  });

  it.each([
    ["empty", ""],
    ["blanks only", "   "],
    ["unknown verb", "status"],
    ["shell", "bash"],
    ["scp", "scp -t /tmp"],
    ["sftp", "internal-sftp"],
    ["list with argument", "list x"],
    ["help with argument", "help me"],
    ["rsync server", "rsync --server -vlogDtpr . /opt"],
  ])("refuses %s with exit 2", (_why, cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.out).not.toContain(OLD);
  });

  it("refuses an absent SSH_ORIGINAL_COMMAND (an interactive login)", () => {
    expect(shim(undefined).code).toBe(2);
  });

  it("ignores the test hooks outside dry-run: the fixed production store is used", () => {
    snapshot(OLD);
    const r = shim("list", { AD_BACKUP_DRY_RUN: "0" });
    expect(r.out).not.toContain(OLD);
    expect(r.code).toBe(3);
  });
});

describe("ad-backup result lines (journal tag ad-backup)", () => {
  const stubTool = (name: string, body: string) => {
    writeFileSync(join(stubBin, name), `#!/bin/bash\n${body}\n`);
    chmodSync(join(stubBin, name), 0o755);
  };
  const unstub = (name: string) => rmSync(join(stubBin, name), { force: true });
  const lines = (l: string) => l.split("\n").filter(Boolean);

  it("list leaves `pull: list n=<count>`", () => {
    snapshot(OLD);
    snapshot(NEW);
    const r = shim("list");
    expect(lines(r.log)).toEqual(["LOGGER -t ad-backup -- pull: list n=2"]);
    expect(r.out).toBe(`${OLD}\n${NEW}\n`);
  });

  it("get leaves `pull: get name=<name> rc=0` and stdout stays the tar stream", () => {
    snapshot(OLD);
    const r = tarList(`get ${OLD}`);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`${OLD}/ai-digest.db`);
    expect(lines(readFileSync(log, "utf8"))).toEqual([`LOGGER -t ad-backup -- pull: get name=${OLD} rc=0`]);
  });

  it("get passes a failing tar's exit code through, logs rc and writes nothing to stdout", () => {
    snapshot(OLD);
    stubTool("tar", "exit 7");
    try {
      const r = shim(`get ${OLD}`);
      expect(r.code).toBe(7);
      expect(r.out).toBe("");
      expect(lines(r.log)).toEqual([`LOGGER -t ad-backup -- pull: get name=${OLD} rc=7`]);
    } finally {
      unstub("tar");
    }
  });

  it("ack leaves `pull: ack name=<name>`", () => {
    snapshot(OLD);
    const r = shim(`ack ${OLD}`);
    expect(r.code).toBe(0);
    expect(r.out).toBe(`acked=${OLD}\n`);
    expect(lines(r.log)).toEqual([`LOGGER -t ad-backup -- pull: ack name=${OLD}`]);
  });

  it("a failing mktemp in ack ends with `pull: ack failed step=mktemp`, exit 3, stamp unchanged", () => {
    snapshot(OLD);
    writeFileSync(join(state, "last-pull"), "1700000000\n");
    stubTool("mktemp", "exit 1");
    try {
      const r = shim(`ack ${OLD}`);
      expect(r.code).toBe(3);
      expect(r.out).not.toContain("acked=");
      expect(lines(r.log)).toEqual(["LOGGER -t ad-backup -- pull: ack failed step=mktemp"]);
      expect(readFileSync(join(state, "last-pull"), "utf8")).toBe("1700000000\n");
    } finally {
      unstub("mktemp");
    }
  });

  it.each(["list", `get ${OLD}`, `ack ${OLD}`])("a missing store logs `pull: store missing verb=...` for %s, exit 3", (cmd) => {
    rmSync(store, { recursive: true });
    const r = shim(cmd);
    expect(r.code).toBe(3);
    expect(lines(r.log)).toEqual([`LOGGER -t ad-backup -- pull: store missing verb=${cmd.split(" ")[0]}`]);
  });

  it("a failing logger changes no verb's output or exit code", () => {
    snapshot(OLD);
    // A logger that also writes to stdout must never reach the verb's stdout (the get tar stream).
    stubTool("logger", "echo logger-noise; echo logger-err >&2; exit 1");
    try {
      const l = shim("list");
      expect([l.code, l.out]).toEqual([0, `${OLD}\n`]);
      const g = tarList(`get ${OLD}`);
      expect(g.code).toBe(0);
      expect(g.out).toContain(`${OLD}/ai-digest.db`);
      const a = shim(`ack ${OLD}`);
      expect([a.code, a.out]).toEqual([0, `acked=${OLD}\n`]);
      rmSync(store, { recursive: true });
      expect(shim("list").code).toBe(3);
    } finally {
      stubTool("logger", 'echo "LOGGER $*" >>"$STUB_LOG"');
    }
  });
});
