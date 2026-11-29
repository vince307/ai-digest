// Home-device pull script, run through /bin/bash with a fake `ssh` on PATH that serves pre-built tar files.
// Fixture tars are built by the test (including hostile ones) so the refusals are proven against real archives.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { openDatabase } from "../../src/core/db/open";
import { runBackup } from "../../src/core/run-backup";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("deploy/home/ai-digest-pull.sh");
const N1 = "ai-digest-20261110T023000Z";
const N2 = "ai-digest-20261111T023000Z";
const N3 = "ai-digest-20261112T023000Z";

let dir: string;
let remote: string; // <name>.tar files the fake server holds
let dest: string;
let stubBin: string;
let calls: string;
let acks: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ad-pull-test-"));
  remote = join(dir, "remote");
  dest = join(dir, "dest");
  stubBin = join(dir, "bin");
  calls = join(dir, "calls.log");
  acks = join(dir, "acks.log");
  mkdirSync(stubBin);
  // fake ssh: `ssh [options] ai-digest-backup <verb> [name]`
  writeFileSync(
    join(stubBin, "ssh"),
    `#!/bin/bash
while [[ $# -gt 0 && "$1" != ai-digest-backup ]]; do shift; done
[[ "$1" == ai-digest-backup ]] || exit 255
shift
echo "$*" >>"$FAKE_CALLS"
[[ -z "\${FAKE_DOWN:-}" ]] || exit 255
case "$1" in
  list) { ls "$FAKE_REMOTE" | sed -n 's/\\.tar$//p'; printf '%s' "\${FAKE_LIST_EXTRA:-}"; } ;;
  get) cat "$FAKE_REMOTE/$2.tar" || exit 1 ;;
  ack) echo "$2" >>"$FAKE_ACKS"; echo "acked=$2" ;;
  *) exit 2 ;;
esac
`,
  );
  chmodSync(join(stubBin, "ssh"), 0o755);
});
beforeEach(() => {
  rmSync(remote, { recursive: true, force: true });
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(remote);
  writeFileSync(calls, "");
  writeFileSync(acks, "");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function sh(cmd: string, cwd: string) {
  const r = spawnSync("/bin/bash", ["-c", cmd], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`fixture failed: ${cmd}\n${r.stderr}`);
}

function sums(root: string) {
  const tool = spawnSync("/bin/bash", ["-c", "command -v sha256sum"]).status === 0 ? "sha256sum" : "shasum -a 256";
  sh(`${tool} data/ai-digest.db sources.yaml meta > SHA256SUMS`, root);
}

/** Builds <remote>/<name>.tar. `mutate` runs on the snapshot dir after the sums exist, before the tar. */
function snapshot(name: string, mutate?: (root: string) => void) {
  const stage = mkdtempSync(join(dir, "stage-"));
  const root = join(stage, name);
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "data/ai-digest.db"), "db " + name);
  writeFileSync(join(root, "sources.yaml"), "channels: []\n");
  writeFileSync(join(root, "meta"), "name=" + name + "\n");
  sums(root);
  mutate?.(root);
  sh(`tar -cf '${join(remote, name + ".tar")}' '${name}'`, stage);
  rmSync(stage, { recursive: true, force: true });
}


/** A snapshot made by the real `runBackup` over a temporary root whose sources live in `data/sources.yaml`. */
async function dataStoreSnapshot(name: string, stamp: Date): Promise<{ dir: string; stored: string }> {
  const base = mkdtempSync(join(tmpdir(), "ad-ds-"));
  const stored = "youtube: []\nblogs: []\n# data store\n";
  mkdirSync(join(base, "data"), { recursive: true });
  writeFileSync(join(base, "sources.yaml"), "# root seed\n");
  writeFileSync(join(base, "data", "sources.yaml"), stored);
  openDatabase(join(base, "data", "ai-digest.db")).close();
  const code = await runBackup({ root: base, now: () => stamp, out: () => {}, err: () => {} }, []);
  if (code !== 0) throw new Error("fixture runBackup failed");
  const snapDir = join(base, "backup-staging", name);
  if (!existsSync(snapDir)) throw new Error("fixture snapshot missing");
  return { dir: snapDir, stored };
}

function pull(env: Record<string, string> = {}, args: string[] = []) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      PATH: `${stubBin}:${process.env.PATH}`,
      HOME: dir,
      AI_DIGEST_PULL_DIR: dest,
      FAKE_REMOTE: remote,
      FAKE_CALLS: calls,
      FAKE_ACKS: acks,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
    timeout: 60000,
  });
  return { code: r.status, out: r.stdout + r.stderr };
}

const held = () => (existsSync(dest) ? readdirSync(dest).sort() : []);
const acked = () => readFileSync(acks, "utf8").split("\n").filter(Boolean);
const gets = () => readFileSync(calls, "utf8").split("\n").filter((l) => l.startsWith("get "));

describe("ai-digest-pull", () => {
  it("fetches new snapshots through a partial, verifies, keeps them and acks the newest", () => {
    snapshot(N1);
    snapshot(N2);
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
    expect(r.out).toContain(`pull: name=${N2} verified`);
    expect(r.out).toContain(`pull: held=2 new=2 pruned=0 acked=${N2}`);
    expect(held()).toEqual([N1, N2]);
    expect(readFileSync(join(dest, N2, "data/ai-digest.db"), "utf8")).toBe("db " + N2);
    expect(acked()).toEqual([N2]);
  });

  it("pulls a snapshot whose sources.yaml came from the data store (no new file name)", async () => {
    const made = await dataStoreSnapshot(N3, new Date("2026-11-12T02:30:00Z"));
    sh(`tar -cf '${join(remote, N3 + ".tar")}' '${N3}'`, join(made.dir, ".."));
    const r = pull();
    expect(r.out).toContain(`pull: held=1 new=1 pruned=0 acked=${N3}`);
    expect(r.code).toBe(0);
    expect(readFileSync(join(dest, N3, "sources.yaml"), "utf8")).toBe(made.stored);
    expect(readdirSync(join(dest, N3)).sort()).toEqual(["SHA256SUMS", "data", "digest", "meta", "sources.yaml"].filter((n) => existsSync(join(dest, N3, n))).sort());
    expect(existsSync(join(dest, N3, "data", "sources.yaml"))).toBe(false);
  });

  it("does not fetch a snapshot it already holds, and still acks the newest", () => {
    snapshot(N1);
    expect(pull().code).toBe(0);
    writeFileSync(calls, "");
    const r = pull();
    expect(r.code).toBe(0);
    expect(gets()).toEqual([]);
    expect(r.out).toContain(`pull: held=1 new=0 pruned=0 acked=${N1}`);
    expect(acked()).toEqual([N1, N1]);
  });

  it("rejects a snapshot whose checksum does not match: discarded, and no older copy is acked in its place, exit 1", () => {
    snapshot(N1);
    snapshot(N2, (root) => writeFileSync(join(root, "data/ai-digest.db"), "tampered"));
    const r = pull();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`pull: name=${N2} rejected |`);
    expect(held()).toEqual([N1]);
    // The server's newest is not held: acking N1 would keep pull_ok fresh while off-server copies have stopped.
    expect(acked()).toEqual([]);
    expect(r.out).toContain("pull: held=1 new=1 pruned=0 acked=none");
  });

  it("rejects a snapshot with a file that SHA256SUMS does not list", () => {
    snapshot(N1, (root) => writeFileSync(join(root, "extra.txt"), "x"));
    const r = pull();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`pull: name=${N1} rejected |`);
    expect(held()).toEqual([]);
    expect(acked()).toEqual([]);
    expect(r.out).toContain("acked=none");
  });

  const withDb = (file: string) => (root: string) => {
    writeFileSync(join(root, file), "extra db");
    sh(`(shasum -a 256 ${file} && cat SHA256SUMS) > SHA256SUMS.new && mv SHA256SUMS.new SHA256SUMS`, root);
  };

  it("pulls a snapshot that carries data/chat.db, and one without it still pulls", () => {
    snapshot(N1);
    snapshot(N2, withDb("data/chat.db"));
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N2} verified`);
    expect(held()).toEqual([N1, N2]);
    expect(readFileSync(join(dest, N2, "data/chat.db"), "utf8")).toBe("extra db");
    expect(acked()).toEqual([N2]);
  });

  it("pulls a snapshot that carries data/share.db", () => {
    snapshot(N1, withDb("data/share.db"));
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
    expect(readFileSync(join(dest, N1, "data/share.db"), "utf8")).toBe("extra db");
  });

  it("pulls a snapshot that carries data/settings.db", () => {
    snapshot(N1, withDb("data/settings.db"));
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
    expect(readFileSync(join(dest, N1, "data/settings.db"), "utf8")).toBe("extra db");
  });

  it("pulls a snapshot that carries data/usage.db", () => {
    snapshot(N1, withDb("data/usage.db"));
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
    expect(readFileSync(join(dest, N1, "data/usage.db"), "utf8")).toBe("extra db");
  });

  it.each(["data/guests.db", "data/newsletter.db"])("pulls a snapshot that carries %s (people backup)", (file) => {
    snapshot(N1, withDb(file));
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
    expect(readFileSync(join(dest, N1, file), "utf8")).toBe("extra db");
  });

  it("an old snapshot (no people files) still verifies with the new script", () => {
    snapshot(N1);
    const r = pull();
    expect(r.code).toBe(0);
    expect(r.out).toContain(`pull: name=${N1} verified`);
  });

  it("still rejects another database name (data/other.db) even when SHA256SUMS lists it", () => {
    snapshot(N1, withDb("data/other.db"));
    const r = pull();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`pull: name=${N1} rejected |`);
    expect(held()).toEqual([]);
  });

  it("rejects a snapshot whose tar holds a symlink (the fixture really contains one)", () => {
    snapshot(N1, (root) => symlinkSync("/etc/passwd", join(root, "link")));
    const listing = spawnSync("tar", ["-tvf", join(remote, N1 + ".tar")], { encoding: "utf8" }).stdout;
    expect(listing).toMatch(/^l/m);
    const r = pull();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`pull: name=${N1} rejected |`);
    expect(held()).toEqual([]);
    expect(acked()).toEqual([]);
  });

  it("rejects a tar with a path outside <name>/", () => {
    const stage = mkdtempSync(join(dir, "stage-"));
    mkdirSync(join(stage, "other"));
    writeFileSync(join(stage, "other/evil"), "x");
    sh(`tar -cf '${join(remote, N1 + ".tar")}' other`, stage);
    rmSync(stage, { recursive: true, force: true });
    const r = pull();
    expect(r.code).toBe(1);
    expect(r.out).toContain(`pull: name=${N1} rejected |`);
    expect(held()).toEqual([]);
    expect(existsSync(join(dest, "other"))).toBe(false);
  });

  it("exits 3 and changes nothing when ssh is unreachable", () => {
    snapshot(N1);
    expect(pull().code).toBe(0);
    const before = held();
    const r = pull({ FAKE_DOWN: "1" });
    expect(r.code).toBe(3);
    expect(held()).toEqual(before);
    expect(acked()).toEqual([N1]);
  });

  it("keeps 30 snapshots: the oldest is removed, foreign files stay", () => {
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, "notes.txt"), "mine");
    mkdirSync(join(dest, "not-a-snapshot"));
    const names: string[] = [];
    for (let d = 1; d <= 31; d++) {
      const n = `ai-digest-202610${String(d).padStart(2, "0")}T023000Z`;
      names.push(n);
      mkdirSync(join(dest, n));
      writeFileSync(join(dest, n, "meta"), "x");
    }
    snapshot(N3);
    const r = pull();
    expect(r.code).toBe(0);
    const snaps = held().filter((n) => n.startsWith("ai-digest-"));
    expect(snaps).toHaveLength(30);
    expect(snaps).not.toContain(names[0]);
    expect(snaps).not.toContain(names[1]);
    expect(snaps).toContain(N3);
    expect(held()).toContain("notes.txt");
    expect(held()).toContain("not-a-snapshot");
    expect(r.out).toContain(`pull: held=30 new=1 pruned=2 acked=${N3}`);
  });

  it("ignores a bad name from list and never asks for it", () => {
    snapshot(N1);
    const r = pull({ FAKE_LIST_EXTRA: "../etc\nai-digest-1\n" });
    expect(r.code).toBe(0);
    expect(gets()).toEqual([`get ${N1}`]);
    expect(held()).toEqual([N1]);
  });

  it("exits 2 on an argument", () => {
    expect(pull({}, ["x"]).code).toBe(2);
    expect(existsSync(dest) && lstatSync(dest).isDirectory() ? held() : []).toEqual([]);
  });
});

describe("home units", () => {
  const read = (f: string) => readFileSync(resolve("deploy/home", f), "utf8");
  const values = (t: string, k: string) => t.split("\n").filter((l) => l.startsWith(k + "=")).map((l) => l.slice(k.length + 1));
  it("service: oneshot, ordered after tailscale and the network, no root, no server address", () => {
    const t = read("ai-digest-pull.service");
    expect(values(t, "Type")).toEqual(["oneshot"]);
    expect(values(t, "After").join(" ")).toMatch(/tailscaled\.service.*network-online\.target|network-online\.target.*tailscaled\.service/);
    expect(values(t, "Wants").join(" ")).toContain("network-online.target");
    expect(values(t, "User")).toEqual([]);
    expect(values(t, "ExecStart")[0]).toMatch(/ai-digest-pull\.sh$/);
    expect(t).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
  });
  it("timer: daily 04:15, persistent", () => {
    const t = read("ai-digest-pull.timer");
    expect(values(t, "OnCalendar")).toEqual(["*-*-* 04:15"]);
    expect(values(t, "Persistent")).toEqual(["true"]);
    expect(values(t, "WantedBy")).toEqual(["timers.target"]);
  });
  it("script holds no address and never calls sudo", () => {
    const t = read("ai-digest-pull.sh");
    expect(t).not.toMatch(/\bsudo\b/);
    expect(t).not.toMatch(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
  });
});
