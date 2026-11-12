#!/usr/bin/env bash
# Production-dependency audit for the gate: high and critical advisories fail (exit 1); a registry or pnpm failure is
# told apart from a finding (exit 3), never read as a pass. No argument.
# Shapes seen with pnpm 12.18.0 (`pnpm audit --prod --audit-level high --json`):
#   ok:        exit 0, JSON {"advisories":{},"metadata":{"vulnerabilities":{"info":0,...,"critical":0},...}}
#   registry:  exit 1, empty stdout, stderr `ERR_PNPM_AUDIT_BAD_RESPONSE ...` (connection refused)
#   finding:   JSON with advisories {<id>: {severity, module_name, findings:[{version}], url}} (exit 1)
set -uo pipefail

if [[ $# -ne 0 ]]; then
  echo "usage: audit-prod.sh" >&2
  exit 2
fi

out=$(mktemp "${TMPDIR:-/tmp}/audit-prod.XXXXXX")
trap 'rm -f "$out"' EXIT

pnpm audit --prod --audit-level high --json >"$out" 2>/dev/null
status=$?

# Prints the advisory lines and the verdict line; exit 0 ok, 1 findings, 3 not an audit report.
AUDIT_FILE="$out" AUDIT_STATUS="$status" node -e '
const fs = require("node:fs");
const raw = fs.readFileSync(process.env.AUDIT_FILE, "utf8");
const fail = (cause) => {
  const line = String(cause).replace(/\s+/g, " ").trim().slice(0, 200);
  console.log("audit: registry unavailable | " + (line || "no output (pnpm exit " + process.env.AUDIT_STATUS + ")"));
  process.exit(3);
};
let report;
try {
  report = JSON.parse(raw);
} catch (e) {
  fail(raw || "output is not JSON");
}
if (!report || typeof report !== "object" || report.error || typeof report.advisories !== "object" || report.advisories === null) {
  fail(report && report.error ? JSON.stringify(report.error) : "JSON is not an audit report");
}
let high = 0;
let critical = 0;
for (const [id, a] of Object.entries(report.advisories)) {
  if (a.severity !== "high" && a.severity !== "critical") continue;
  if (a.severity === "high") high += 1; else critical += 1;
  const version = (a.findings && a.findings[0] && a.findings[0].version) || "unknown";
  console.log("audit: " + a.severity + " " + (a.module_name || a.name || "unknown") + "@" + version + " " + (a.url || id));
}
if (high + critical > 0) {
  console.log("audit: failed high=" + high + " critical=" + critical);
  process.exit(1);
}
console.log("audit: ok prod high=0 critical=0");
'
exit $?
