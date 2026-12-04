// Static checks of the S-07 unit files and their listing in the installer. No systemd needed: the offline
// `systemd-analyze verify` of the same files runs in deploy/ops/install-ops.test.sh.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = resolve("deploy/systemd");
const read = (name: string) => readFileSync(resolve(DIR, name), "utf8");

const UNITS = [
  "ai-digest-daily.service",
  "ai-digest-daily.timer",
  "ai-digest-friday.service",
  "ai-digest-friday.timer",
  "ai-digest-check.service",
  "ai-digest-check.timer",
  "ai-digest-alert@.service",
  "ai-digest-portal.service",
  "ai-digest-backup.service",
  "ai-digest-backup.timer",
  "ai-digest-manual.service",
  "ai-digest-manual.path",
  "ai-digest-newsletter.service",
  "ai-digest-tuesday.service",
  "ai-digest-tuesday.timer",
];
const RUN_SERVICES = ["daily", "friday", "tuesday", "check", "backup"];
const values = (text: string, key: string) =>
  text
    .split("\n")
    .filter((l) => l.startsWith(`${key}=`))
    .map((l) => l.slice(key.length + 1));

describe("unit files", () => {
  it("the directory holds exactly the fifteen units, the wrapper and its tests", () => {
    const units = readdirSync(DIR).filter((f) => /\.(service|timer|path)$/.test(f));
    expect(units.sort()).toEqual([...UNITS].sort());
  });

  it.each(RUN_SERVICES)("%s service: oneshot wrapper call, OnFailure alert, journal identity", (mode) => {
    const t = read(`ai-digest-${mode}.service`);
    expect(values(t, "Type")).toEqual(["oneshot"]);
    expect(values(t, "ExecStart")).toEqual([`/usr/local/sbin/ai-digest-run ${mode}`]);
    expect(values(t, "OnFailure")).toEqual(["ai-digest-alert@%n.service"]);
    expect(values(t, "SyslogIdentifier")).toEqual(["ai-digest-run"]);
    expect(values(t, "After")[0]).toContain("network-online.target");
  });

  it("portal service: long-running, restarts on failure, alert on failure, no timer", () => {
    const t = read("ai-digest-portal.service");
    expect(values(t, "Type")).toEqual(["simple"]);
    expect(values(t, "ExecStart")).toEqual(["/usr/local/sbin/ai-digest-run portal"]);
    expect(values(t, "Restart")).toEqual(["on-failure"]);
    expect(values(t, "RestartSec")).toEqual(["5"]);
    expect(values(t, "StartLimitIntervalSec")).toHaveLength(1);
    expect(values(t, "StartLimitBurst")).toHaveLength(1);
    expect(values(t, "OnFailure")).toEqual(["ai-digest-alert@%n.service"]);
    expect(values(t, "After")[0]).toContain("docker.service");
    expect(values(t, "After")[0]).toContain("network-online.target");
    expect(values(t, "Wants")[0]).toContain("docker.service");
    expect(values(t, "SyslogIdentifier")).toEqual(["ai-digest-portal"]);
    expect(values(t, "TimeoutStopSec")).toEqual(["20"]);
    // Next's server exits 143 on SIGTERM (130 on SIGINT) and `docker run` passes that code on, so a plain stop or the
    // deploy's try-restart would otherwise leave the unit failed and fire OnFailure= (impl-review). The supervision keys
    // that restart the same 143 from outside are pinned in the next test.
    expect(values(t, "SuccessExitStatus")).toEqual(["130 143"]);
    expect(values(t, "ExecStopPost")).toEqual(["-/usr/local/sbin/ai-digest-run portal-stopped"]);
    expect(values(t, "WantedBy")).toEqual(["multi-user.target"]);
    expect(readdirSync(DIR).filter((f) => f.startsWith("ai-digest-portal") && f.endsWith(".timer"))).toEqual([]);
  });

  it("portal service supervises itself: a stop from outside (143) restarts, a docker restart is planned, a flapping hang stops mailing", () => {
    const t = read("ai-digest-portal.service");
    // research § 2: SuccessExitStatus keeps `systemctl stop`/try-restart silent; RestartForceExitStatus restarts the
    // same 143 when it comes from outside (docker stop, OOM-less external kill), PartOf= follows a dockerd restart.
    expect(values(t, "SuccessExitStatus")).toEqual(["130 143"]);
    expect(values(t, "RestartForceExitStatus")).toEqual(["143"]);
    expect(values(t, "PartOf")).toEqual(["docker.service"]);
    expect(values(t, "StartLimitIntervalSec")).toEqual(["3600"]);
    expect(values(t, "StartLimitBurst")).toEqual(["5"]);
  });

  it("only the daily service treats exit 1 (items only) as a success; friday, tuesday, check and alert have none", () => {
    expect(values(read("ai-digest-daily.service"), "SuccessExitStatus")).toEqual(["1"]);
    for (const u of ["ai-digest-friday.service", "ai-digest-tuesday.service", "ai-digest-check.service", "ai-digest-alert@.service"]) {
      expect(values(read(u), "SuccessExitStatus"), u).toEqual([]);
    }
  });

  it("the check unit starts after daily and friday (After=, not Wants=/Requires=) so a running job is waited for", () => {
    const t = read("ai-digest-check.service");
    const after = values(t, "After").join(" ");
    expect(after).toContain("ai-digest-daily.service");
    expect(after).toContain("ai-digest-friday.service");
    expect(after).toContain("ai-digest-tuesday.service");
    for (const key of ["Wants", "Requires", "BindsTo", "Requisite", "PartOf"]) {
      expect(values(t, key).join(" "), key).not.toMatch(/ai-digest-(daily|friday|tuesday)\.service/);
    }
  });

  it("manual units: the path watches the spool with a trigger limit, the service has no exit-1 tolerance", () => {
    const p = read("ai-digest-manual.path");
    expect(values(p, "DirectoryNotEmpty")).toEqual(["/opt/ai-digest/manual/requests"]);
    expect(values(p, "Unit")).toEqual(["ai-digest-manual.service"]);
    expect(values(p, "TriggerLimitIntervalSec")).toEqual(["60"]);
    expect(values(p, "TriggerLimitBurst")).toEqual(["5"]);
    expect(values(p, "WantedBy")).toEqual(["paths.target"]);
    const t = read("ai-digest-manual.service");
    expect(values(t, "Type")).toEqual(["oneshot"]);
    expect(values(t, "ExecStart")).toEqual(["/usr/local/sbin/ai-digest-run manual"]);
    expect(values(t, "SuccessExitStatus")).toEqual([]);
    expect(values(t, "OnFailure")).toEqual(["ai-digest-alert@%n.service"]);
    expect(values(t, "SyslogIdentifier")).toEqual(["ai-digest-run"]);
    expect(values(t, "TimeoutStartSec")).toEqual(["25min"]);
    expect(values(t, "Wants")[0]).toContain("docker.service");
    expect(values(t, "After")[0]).toContain("network-online.target");
    expect(values(t, "After")[0]).toContain("docker.service");
  });

  it("newsletter service: a static oneshot the wrapper starts, 40 min budget, no timer and no [Install]", () => {
    const t = read("ai-digest-newsletter.service");
    expect(values(t, "Description")).toEqual(["AI Digest newsletter run (the edition to confirmed subscribers)"]);
    expect(values(t, "Type")).toEqual(["oneshot"]);
    expect(values(t, "ExecStart")).toEqual(["/usr/local/sbin/ai-digest-run newsletter"]);
    expect(values(t, "OnFailure")).toEqual(["ai-digest-alert@%n.service"]);
    expect(values(t, "SyslogIdentifier")).toEqual(["ai-digest-run"]);
    expect(values(t, "TimeoutStartSec")).toEqual(["40min"]);
    expect(values(t, "SuccessExitStatus")).toEqual([]);
    expect(values(t, "Wants")[0]).toContain("docker.service");
    expect(values(t, "After")[0]).toContain("network-online.target");
    expect(t).not.toContain("[Install]");
    expect(existsSync(join(DIR, "ai-digest-newsletter.timer"))).toBe(false);
  });

  it("backup service: no exit-1 tolerance, 20 min budget for lock, step and publish", () => {
    const t = read("ai-digest-backup.service");
    expect(values(t, "SuccessExitStatus")).toEqual([]);
    expect(values(t, "TimeoutStartSec")).toEqual(["20min"]);
    expect(values(t, "Description")[0]).toMatch(/backup/i);
  });

  it("service timeouts: daily 3 h, friday and tuesday 2 h, check and alert 10 min", () => {
    expect(values(read("ai-digest-daily.service"), "TimeoutStartSec")).toEqual(["3h"]);
    expect(values(read("ai-digest-friday.service"), "TimeoutStartSec")).toEqual(["2h"]);
    expect(values(read("ai-digest-tuesday.service"), "TimeoutStartSec")).toEqual(["2h"]);
    expect(values(read("ai-digest-check.service"), "TimeoutStartSec")).toEqual(["13min"]);
    expect(values(read("ai-digest-alert@.service"), "TimeoutStartSec")).toEqual(["10min"]);
  });

  it("the alert template has no OnFailure and passes the failed unit name", () => {
    const t = read("ai-digest-alert@.service");
    expect(values(t, "OnFailure")).toEqual([]);
    expect(values(t, "ExecStart")).toEqual(["/usr/local/sbin/ai-digest-run alert %i"]);
  });

  it.each([
    ["daily", ["*-*-* 05:00 Europe/Warsaw"]],
    ["friday", ["Fri *-*-* 06:00 Europe/Warsaw", "Fri *-*-* 07:30 Europe/Warsaw"]],
    ["tuesday", ["Tue *-*-* 06:00 Europe/Warsaw", "Tue *-*-* 07:30 Europe/Warsaw"]],
    ["check", ["*-*-* 09:15 Europe/Warsaw"]],
    ["backup", ["*-*-* 03:30 Europe/Warsaw"]],
  ])("%s timer: calendars, Persistent, WantedBy", (name, calendars) => {
    const t = read(`ai-digest-${name}.timer`);
    expect(values(t, "OnCalendar")).toEqual(calendars);
    expect(values(t, "Persistent")).toEqual(["true"]);
    expect(values(t, "WantedBy")).toEqual(["timers.target"]);
  });

  it("no unit forces a run, names a week label or gives send an argument", () => {
    for (const u of UNITS) {
      const exec = values(read(u), "ExecStart").join("\n");
      expect(exec, u).not.toContain("--force");
      expect(exec, u).not.toMatch(/\bsend\b/);
      expect(exec, u).not.toMatch(/\d{4}-W\d{2}/);
      expect(read(u), u).not.toContain("--force");
    }
  });

  it("install-ops.sh lists exactly these fifteen units", () => {
    const sh = readFileSync(resolve("deploy/ops/install-ops.sh"), "utf8");
    const block = /UNITS=\(([^)]*)\)/.exec(sh);
    expect(block).not.toBeNull();
    const listed = (block?.[1] ?? "").split(/\s+/).filter(Boolean);
    expect(listed.sort()).toEqual([...UNITS].sort());
  });

  it("install-ops.sh never enables or starts anything", () => {
    const sh = readFileSync(resolve("deploy/ops/install-ops.sh"), "utf8");
    const code = sh
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(code).not.toMatch(/systemctl\s+(enable|start|restart|reenable|link)\b/);
  });
});
