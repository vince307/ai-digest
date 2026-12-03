#!/usr/bin/env bash
# Integration test of deploy/ops/install-ops.sh in a throwaway Ubuntu 24.04 container, without Docker; the systemd tools are
# installed (offline `systemd-analyze verify` of the units) but systemd is not PID 1.
# From the repo root:
#   docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh
# Env: INSTALL_SH (default /src/deploy/ops/install-ops.sh) lets a break experiment point at a scratch copy.
# Checks: files and modes, visudo, sshd -t, the effective sshd config for ad-ops/ops/root, the sudo rule end to end
# through the forced command (and that sudo's env_reset drops the caller's hooks), rejections, a CoiledSpring fixture
# left byte-identical, and that a second run changes nothing.
set -euo pipefail

fail() {
  echo "FAIL: $*" >&2
  exit 1
}
pass() {
  echo "PASS: $*"
}

INSTALL_SH="${INSTALL_SH:-/src/deploy/ops/install-ops.sh}"
SRC="$(dirname "$INSTALL_SH")"

export DEBIAN_FRONTEND=noninteractive
apt-get update -q >/dev/null
apt-get install -y -q sudo openssh-server systemd >/dev/null
ssh-keygen -A >/dev/null
install -d -m 755 /run/sshd

# The fake CoiledSpring setup that is already on the shared VPS.
useradd --create-home --shell /bin/bash ops
printf '#!/bin/sh\necho cs-ops stub\n' >/usr/local/sbin/cs-ops
chmod 755 /usr/local/sbin/cs-ops
printf 'ops ALL=(root) NOPASSWD: /usr/local/sbin/cs-ops-root\n' >/etc/sudoers.d/coiled-spring-ops
chmod 440 /etc/sudoers.d/coiled-spring-ops
printf 'Match User ops\n    ForceCommand /usr/local/sbin/cs-ops\n    PermitTTY no\n' \
  >/etc/ssh/sshd_config.d/60-coiled-spring-ops.conf
fixture="/usr/local/sbin/cs-ops /etc/sudoers.d/coiled-spring-ops /etc/ssh/sshd_config.d/60-coiled-spring-ops.conf"
# shellcheck disable=SC2086 # intentional word splitting of the fixture list
fixture_before="$(sha256sum $fixture)"

match="host=vps,addr=100.64.0.1"
ops_before="$(sshd -T -C "user=ops,$match")"
root_before="$(sshd -T -C "user=root,$match")"
grep -qx 'forcecommand /usr/local/sbin/cs-ops' <<<"$ops_before" || fail "fixture: ops has no forced command"

first="$(bash "$INSTALL_SH" 2>&1)" || fail "first run failed (installer exit non-zero): $first"
echo "$first"

for f in ad-ops ad-ops-root ad-deploy ad-deploy-root ad-backup; do
  [[ "$(stat -c '%a %U:%G' "/usr/local/sbin/$f")" == "755 root:root" ]] || fail "/usr/local/sbin/$f mode/owner"
  cmp -s "$SRC/$f" "/usr/local/sbin/$f" || fail "/usr/local/sbin/$f content"
done
[[ "$(stat -c '%a %U:%G' /etc/sudoers.d/ai-digest-ops)" == "440 root:root" ]] || fail "sudoers mode/owner"
[[ "$(stat -c '%a %U:%G' /etc/ssh/sshd_config.d/61-ai-digest-ops.conf)" == "644 root:root" ]] || fail "sshd drop-in mode/owner"
[[ "$(stat -c '%a %U:%G' /home/ad-ops/.ssh)" == "700 ad-ops:ad-ops" ]] || fail "~ad-ops/.ssh mode"
[[ "$(stat -c '%a %U:%G' /home/ad-ops/.ssh/authorized_keys)" == "600 ad-ops:ad-ops" ]] || fail "authorized_keys mode"
[[ "$(stat -c '%a %U:%G' /opt/ai-digest)" == "755 root:root" ]] || fail "/opt/ai-digest mode/owner"
[[ " $(id -nG ad-ops) " != *" docker "* ]] || fail "ad-ops is in group docker"
pass "files, modes and owners"

visudo -cq || fail "visudo -c"
sshd -t || fail "sshd -t"
pass "visudo -c and sshd -t"

ad_config="$(sshd -T -C "user=ad-ops,$match")"
for line in "forcecommand /usr/local/sbin/ad-ops" "disableforwarding yes" "permittty no" "passwordauthentication no" \
  "kbdinteractiveauthentication no" "allowtcpforwarding no" "allowstreamlocalforwarding no" "x11forwarding no" \
  "allowagentforwarding no" "permittunnel no"; do
  grep -qx "$line" <<<"$ad_config" || fail "sshd -T for ad-ops lacks: $line"
done
pass "sshd: forced command and no forwarding for ad-ops"

[[ "$(sshd -T -C "user=ops,$match")" == "$ops_before" ]] || fail "effective sshd config of ops changed"
grep -qx 'forcecommand /usr/local/sbin/cs-ops' <<<"$(sshd -T -C "user=ops,$match")" || fail "ops lost its forced command"
[[ "$(sshd -T -C "user=root,$match")" == "$root_before" ]] || fail "effective sshd config of root changed"
pass "sshd: ops and root effective config unchanged (drop-in Match scoped to ad-ops)"

sudo_rules="$(sudo -l -U ad-ops)"
grep -qF "(root) NOPASSWD: /usr/local/sbin/ad-ops-root" <<<"$sudo_rules" || fail "sudo rule missing: $sudo_rules"
[[ "$(grep -c NOPASSWD <<<"$sudo_rules")" == 1 ]] || fail "ad-ops has more than one sudo rule"
if su ad-ops -s /bin/bash -c 'sudo -n /bin/true' 2>/dev/null; then
  fail "ad-ops can sudo /bin/true"
fi
pass "the only sudo rule is ad-ops-root"

# The forced command as sshd runs it: ad-ops's shell with -c, the command in SSH_ORIGINAL_COMMAND.
# $2 is an optional prefix of extra caller environment assignments.
as_ops() {
  su ad-ops -s /bin/bash -c "${2:-}SSH_ORIGINAL_COMMAND=$(printf '%q' "$1") /usr/local/sbin/ad-ops"
}
help_out="$(as_ops help)" || fail "ad-ops: help failed"
grep -q "probe-transcripts" <<<"$help_out" || fail "ad-ops: help output: $help_out"

status_out="$(as_ops status 2>&1)" || fail "ad-ops: status failed: $status_out"
grep -qx 'app_tag=none' <<<"$status_out" || fail "ad-ops: status: $status_out"
grep -qx 'image_present=unknown' <<<"$status_out" || fail "ad-ops: status: $status_out"
for key in portal portal_active portal_tag portal_health portal_ready portal_problems portal_chat portal_chat_reason portal_chat_bin portal_chat_db portal_share_db manual_path manual_path_active manual_path_result manual_path_orphan backup_timer backup_people backup_ok_age pull_ok_age; do
  grep -qE "^${key}=[a-z0-9-]+$" <<<"$status_out" || fail "ad-ops: status has no ${key} line: $status_out"
done

# env_reset: a valid sha in a caller-chosen dir, with every hook of ad-ops-root set in the caller's environment.
install -d /tmp/evil
printf 'APP_TAG=%s\n' "$(printf 'a%.0s' $(seq 1 40))" >/tmp/evil/deploy.env
evil_out="$(as_ops status "AD_OPS_APP_DIR=/tmp/evil AD_OPS_DRY_RUN=1 AD_OPS_TEST_PATH=/tmp/evil " 2>&1)" ||
  fail "ad-ops: status with hostile env failed: $evil_out"
grep -qx 'app_tag=none' <<<"$evil_out" || fail "env_reset: AD_OPS_APP_DIR leaked: $evil_out"
grep -qx 'image_present=unknown' <<<"$evil_out" || fail "env_reset: status changed: $evil_out"
grep -q 'DRY:\|AUDIT:' <<<"$evil_out" && fail "env_reset: AD_OPS_DRY_RUN leaked: $evil_out"
# Positive control: ad-ops-root as root with the same env does honour the hooks, so the test above can fail.
ctl="$(AD_OPS_APP_DIR=/tmp/evil AD_OPS_DRY_RUN=1 /usr/local/sbin/ad-ops-root status 2>&1)"
grep -qx "app_tag=$(printf 'a%.0s' $(seq 1 40))" <<<"$ctl" || fail "control: hooks not honoured as root: $ctl"
pass "status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH"

for bad in "status; id" "bash" "scp -t /tmp"; do
  code=0
  as_ops "$bad" >/dev/null 2>&1 || code=$?
  [[ "$code" == 2 ]] || fail "ad-ops: '$bad' not rejected (exit $code)"
done
code=0
su ad-ops -s /bin/bash -c "/usr/local/sbin/ad-ops-root help" >/dev/null 2>&1 || code=$?
[[ "$code" == 1 ]] || fail "ad-ops-root ran without sudo (exit $code)"
pass "forced command reaches ad-ops-root through sudo; rejections hold"

probe_code=0
probe_out="$(as_ops probe-transcripts 2>&1)" || probe_code=$?
[[ "$probe_code" == 3 ]] || fail "ad-ops: probe-transcripts without APP_TAG exited $probe_code: $probe_out"
grep -q 'no valid APP_TAG' <<<"$probe_out" || fail "ad-ops: probe-transcripts output: $probe_out"
! grep -q 'DRY:' <<<"$probe_out" || fail "ad-ops: probe-transcripts ran in dry-run: $probe_out"
pass "probe-transcripts without APP_TAG exits 3 before docker"

# The installer never creates the proxy file (the maintainer writes it, deploy/README.md § 14).
[[ ! -e /opt/ai-digest/transcript-proxy ]] || fail "installer created /opt/ai-digest/transcript-proxy"
pass "installer creates no transcript-proxy file"

# Real root ownership: a valid root 0600 file passes validation (the run goes on to the APP_TAG refusal), the same file
# owned by another user and a symlink to it are refused with exit 3, and the value is never printed.
proxy_secret="s3cretproxypass"
proxy_value="http://u:${proxy_secret}@100.64.0.9:8888"
proxy_file=/opt/ai-digest/transcript-proxy
install -m 600 -o root -g root /dev/null "$proxy_file"
printf '%s\n' "$proxy_value" >"$proxy_file"
code=0
out="$(as_ops probe-transcripts 2>&1)" || code=$?
[[ "$code" == 3 ]] || fail "proxy file: valid file exit $code: $out"
grep -q 'no valid APP_TAG' <<<"$out" || fail "proxy file: valid file was not accepted: $out"
status_out="$(as_ops status 2>&1)" || fail "proxy file: status failed: $status_out"
grep -qx 'proxy_file=set' <<<"$status_out" || fail "proxy file: status: $status_out"
chown nobody "$proxy_file"
code=0
out="$(as_ops probe-transcripts 2>&1)" || code=$?
[[ "$code" == 3 ]] || fail "proxy file: foreign owner exit $code: $out"
grep -q 'not owned by root' <<<"$out" || fail "proxy file: foreign owner message: $out"
grep -qF "$proxy_secret" <<<"$out" && fail "proxy file: the value was printed: $out"
rm -f "$proxy_file"
install -m 600 -o root -g root /dev/null /root/real-proxy-file
printf '%s\n' "$proxy_value" >/root/real-proxy-file
ln -s /root/real-proxy-file "$proxy_file"
code=0
out="$(as_ops probe-transcripts 2>&1)" || code=$?
[[ "$code" == 3 ]] || fail "proxy file: symlink exit $code: $out"
grep -q 'symlink' <<<"$out" || fail "proxy file: symlink message: $out"
grep -qF "$proxy_secret" <<<"$out" && fail "proxy file: the value was printed: $out"
rm -f "$proxy_file" /root/real-proxy-file
pass "probe-transcripts proxy file: root-owned accepted, foreign owner and symlink refused with exit 3, value never printed"

# --- ad-deploy: second account ---------------------------------------------------------------------------------------
[[ "$(stat -c '%a %U:%G' /etc/sudoers.d/ai-digest-deploy)" == "440 root:root" ]] || fail "deploy sudoers mode/owner"
[[ "$(stat -c '%a %U:%G' /etc/ssh/sshd_config.d/62-ai-digest-deploy.conf)" == "644 root:root" ]] || fail "deploy drop-in mode/owner"
[[ "$(stat -c '%a %U:%G' /home/ad-deploy/.ssh)" == "700 ad-deploy:ad-deploy" ]] || fail "~ad-deploy/.ssh mode"
[[ "$(stat -c '%a %U:%G' /home/ad-deploy/.ssh/authorized_keys)" == "600 ad-deploy:ad-deploy" ]] || fail "deploy authorized_keys mode"
[[ " $(id -nG ad-deploy) " != *" docker "* ]] || fail "ad-deploy is in group docker"
deploy_config="$(sshd -T -C "user=ad-deploy,$match")"
for line in "forcecommand /usr/local/sbin/ad-deploy" "disableforwarding yes" "permittty no" "passwordauthentication no" \
  "kbdinteractiveauthentication no" "allowtcpforwarding no" "allowstreamlocalforwarding no" "x11forwarding no" \
  "allowagentforwarding no" "permittunnel no"; do
  grep -qx "$line" <<<"$deploy_config" || fail "sshd -T for ad-deploy lacks: $line"
done
[[ "$(sshd -T -C "user=ad-ops,$match")" == "$ad_config" ]] || fail "effective sshd config of ad-ops changed by the deploy drop-in"
[[ "$(sshd -T -C "user=ops,$match")" == "$ops_before" ]] || fail "effective sshd config of ops changed by the deploy drop-in"
deploy_rules="$(sudo -l -U ad-deploy)"
grep -qF "(root) NOPASSWD: /usr/local/sbin/ad-deploy-root" <<<"$deploy_rules" || fail "deploy sudo rule missing: $deploy_rules"
[[ "$(grep -c NOPASSWD <<<"$deploy_rules")" == 1 ]] || fail "ad-deploy has more than one sudo rule"
pass "ad-deploy: files, sudo rule and sshd scoped to ad-deploy"

# The forced command as sshd runs it; stdin is the caller's (the deploy job pipes the registry token through it).
# $2 is an optional prefix of extra caller environment assignments.
as_deploy() {
  su ad-deploy -s /bin/bash -c "${2:-}SSH_ORIGINAL_COMMAND=$(printf '%q' "$1") /usr/local/sbin/ad-deploy"
}
sha40="$(printf 'b%.0s' $(seq 1 40))"
# Docker is not installed here, so the image is absent. Three distinct outcomes tell where stdin went:
#   no token / malformed token -> rejected before any docker call; well-formed token -> reaches `docker login`.
code=0
out="$(printf 'not a token!\n' | as_deploy "deploy $sha40" 2>&1)" || code=$?
[[ "$code" == 1 ]] || fail "ad-deploy: malformed token exit $code: $out"
grep -q 'no valid registry token' <<<"$out" || fail "ad-deploy: malformed token message: $out"
code=0
out="$(as_deploy "deploy $sha40" </dev/null 2>&1)" || code=$?
[[ "$code" == 1 ]] || fail "ad-deploy: empty stdin exit $code: $out"
grep -q 'no valid registry token' <<<"$out" || fail "ad-deploy: empty stdin message: $out"
# Shaped like GitHub's stateless GITHUB_TOKEN (ghs_<app id>_<JWT>, ~520 chars, `.` and `-`).
token_like="ghs_123456_eyJ$(printf 'T%.0s' $(seq 1 250))-_x.eyJ$(printf 'U%.0s' $(seq 1 250)).sig-_"
code=0
out="$(printf '%s\n' "$token_like" | as_deploy "deploy $sha40" 2>&1)" || code=$?
[[ "$code" == 1 ]] || fail "ad-deploy: well-formed token exit $code: $out"
grep -q 'registry login failed' <<<"$out" || fail "ad-deploy: stdin did not reach the root script through sudo: $out"
grep -qF "$token_like" <<<"$out" && fail "ad-deploy: the token was printed: $out"
# env_reset: the root script's hooks set in the caller's environment must not reach it.
out="$(printf '%s\n' "$token_like" | as_deploy "deploy $sha40" "AD_DEPLOY_DRY_RUN=1 AD_DEPLOY_APP_DIR=/tmp/evil AD_DEPLOY_TEST_PATH=/tmp/evil " 2>&1)" || true
grep -q 'DRY:' <<<"$out" && fail "env_reset: AD_DEPLOY_DRY_RUN leaked: $out"
grep -q 'registry login failed' <<<"$out" || fail "env_reset: unexpected output: $out"
pass "ad-deploy deploy reads the token from stdin through sudo"

for bad in "deploy; id" "bash" "deploy $sha40 extra"; do
  code=0
  as_deploy "$bad" >/dev/null 2>&1 </dev/null || code=$?
  [[ "$code" == 2 ]] || fail "ad-deploy: '$bad' not rejected (exit $code)"
done
code=0
su ad-deploy -s /bin/bash -c "sudo -n /usr/local/sbin/ad-ops-root help" >/dev/null 2>&1 || code=$?
[[ "$code" != 0 ]] || fail "ad-deploy ran ad-ops-root"
code=0
su ad-ops -s /bin/bash -c "sudo -n /usr/local/sbin/ad-deploy-root help" >/dev/null 2>&1 || code=$?
[[ "$code" != 0 ]] || fail "ad-ops ran ad-deploy-root"
pass "ad-deploy and ad-ops cannot run each other's root script"

# --- ad-backup: third account, pull access to the snapshots; no sudo rule at all ------------------------------------------
[[ "$(stat -c '%a %U:%G' /etc/ssh/sshd_config.d/63-ai-digest-backup.conf)" == "644 root:root" ]] || fail "backup drop-in mode/owner"
[[ "$(stat -c '%a %U:%G' /home/ad-backup/.ssh)" == "700 ad-backup:ad-backup" ]] || fail "~ad-backup/.ssh mode"
[[ "$(stat -c '%a %U:%G' /home/ad-backup/.ssh/authorized_keys)" == "600 ad-backup:ad-backup" ]] || fail "backup authorized_keys mode"
[[ ! -s /home/ad-backup/.ssh/authorized_keys ]] || fail "installer wrote authorized_keys content"
[[ "$(stat -c '%a %U:%G' /opt/ai-digest/backups)" == "750 root:ad-backup" ]] || fail "/opt/ai-digest/backups mode/owner"
[[ "$(stat -c '%a %U:%G' /var/lib/ad-backup)" == "755 ad-backup:ad-backup" ]] || fail "/var/lib/ad-backup mode/owner"
[[ " $(id -nG ad-backup) " != *" docker "* ]] || fail "ad-backup is in group docker"
[[ "$(passwd -S ad-backup | cut -d' ' -f2)" == L ]] || fail "ad-backup has a usable password"
backup_config="$(sshd -T -C "user=ad-backup,$match")"
for line in "forcecommand /usr/local/sbin/ad-backup" "disableforwarding yes" "permittty no" "passwordauthentication no" \
  "kbdinteractiveauthentication no" "allowtcpforwarding no" "allowstreamlocalforwarding no" "x11forwarding no" \
  "allowagentforwarding no" "permittunnel no" "permituserrc no"; do
  grep -qx "$line" <<<"$backup_config" || fail "sshd -T for ad-backup lacks: $line"
done
[[ "$(sshd -T -C "user=ad-ops,$match")" == "$ad_config" ]] || fail "effective sshd config of ad-ops changed by the backup drop-in"
[[ "$(sshd -T -C "user=ad-deploy,$match")" == "$deploy_config" ]] || fail "effective sshd config of ad-deploy changed by the backup drop-in"
[[ "$(sshd -T -C "user=ops,$match")" == "$ops_before" ]] || fail "effective sshd config of ops changed by the backup drop-in"
[[ "$(sshd -T -C "user=root,$match")" == "$root_before" ]] || fail "effective sshd config of root changed by the backup drop-in"
# No sudo rule of any kind for ad-backup: no sudoers file names it and sudo -l grants nothing.
grep -rlw ad-backup /etc/sudoers /etc/sudoers.d 2>/dev/null && fail "a sudoers file mentions ad-backup"
backup_rules="$(sudo -l -U ad-backup 2>&1)"
grep -qiE 'not allowed to run sudo' <<<"$backup_rules" || fail "ad-backup has a sudo rule: $backup_rules"
if su ad-backup -s /bin/bash -c 'sudo -n /bin/true' 2>/dev/null; then
  fail "ad-backup can sudo /bin/true"
fi
pass "ad-backup: files, modes, forced command and no sudo; other accounts' sshd config unchanged"

# A fixture snapshot as the wrapper publishes it (root:ad-backup, dirs 0750, files 0640).
snap=ai-digest-20261112T023000Z
install -d -o root -g ad-backup -m 750 "/opt/ai-digest/backups/$snap" "/opt/ai-digest/backups/$snap/data"
printf 'fixture-db' >"/opt/ai-digest/backups/$snap/data/ai-digest.db"
(cd "/opt/ai-digest/backups/$snap" && sha256sum data/ai-digest.db >SHA256SUMS)
chown -R root:ad-backup "/opt/ai-digest/backups/$snap"
chmod 640 "/opt/ai-digest/backups/$snap/SHA256SUMS" "/opt/ai-digest/backups/$snap/data/ai-digest.db"
as_backup() {
  su ad-backup -s /bin/bash -c "SSH_ORIGINAL_COMMAND=$(printf '%q' "$1") /usr/local/sbin/ad-backup"
}
[[ "$(as_backup list)" == "$snap" ]] || fail "ad-backup list: $(as_backup list)"
tar_list="$(as_backup "get $snap" | tar -t)" || fail "ad-backup get piped to tar -t failed"
grep -qx "$snap/data/ai-digest.db" <<<"$tar_list" || fail "ad-backup get: tar lists: $tar_list"
grep -qx "$snap/SHA256SUMS" <<<"$tar_list" || fail "ad-backup get: tar lists: $tar_list"
for bad in "scp -t /tmp" "get ../x" "get $snap/data" "bash" "status" "get $snap; id"; do
  code=0
  as_backup "$bad" >/dev/null 2>&1 || code=$?
  [[ "$code" == 2 ]] || fail "ad-backup: '$bad' not rejected (exit $code)"
done
code=0
as_backup "ack ai-digest-20200101T000000Z" >/dev/null 2>&1 || code=$?
[[ "$code" == 2 ]] || fail "ad-backup: ack of an absent snapshot exit $code"
[[ ! -e /var/lib/ad-backup/last-pull ]] || fail "ad-backup: a refused ack wrote the stamp"
as_backup "ack $snap" >/dev/null || fail "ad-backup: ack of the fixture failed"
grep -qE '^[0-9]{10}$' /var/lib/ad-backup/last-pull || fail "ad-backup: stamp is not one epoch line"
[[ "$(stat -c '%U' /var/lib/ad-backup/last-pull)" == ad-backup ]] || fail "ad-backup: stamp owner"
# Read-only on the store: the account can neither add nor change nor delete anything in it.
if su ad-backup -s /bin/bash -c "touch /opt/ai-digest/backups/x" 2>/dev/null; then fail "ad-backup can create in the store"; fi
if su ad-backup -s /bin/bash -c "rm -rf /opt/ai-digest/backups/$snap" 2>/dev/null; then fail "ad-backup can delete a snapshot"; fi
if su ad-backup -s /bin/bash -c "printf x >>/opt/ai-digest/backups/$snap/SHA256SUMS" 2>/dev/null; then fail "ad-backup can write a snapshot file"; fi
[[ -d "/opt/ai-digest/backups/$snap" ]] || fail "the fixture snapshot is gone"
# The account cannot read the server's secrets either.
install -m 600 -o root -g root /dev/null /opt/ai-digest/secrets.env
if su ad-backup -s /bin/bash -c "cat /opt/ai-digest/secrets.env" 2>/dev/null; then fail "ad-backup can read secrets.env"; fi
rm -f /opt/ai-digest/secrets.env
pass "ad-backup: list, get piped to tar -t, ack and rejections through the forced command; read-only store, no secrets"
# The forced command is the only shell: scp/sftp style commands never reach a file transfer.
code=0
su ad-backup -s /bin/bash -c "SSH_ORIGINAL_COMMAND='scp -t /opt/ai-digest/backups' /usr/local/sbin/ad-backup" >/dev/null 2>&1 || code=$?
[[ "$code" == 2 ]] || fail "ad-backup: scp -t exit $code"
pass "ad-backup: scp -t refused"
rm -rf "/opt/ai-digest/backups/$snap" /var/lib/ad-backup/last-pull

# --- Schedule (S-07): wrapper and units installed and verified offline; nothing enabled ---------------------------------
UNITS="ai-digest-daily.service ai-digest-daily.timer ai-digest-friday.service ai-digest-friday.timer ai-digest-check.service ai-digest-check.timer ai-digest-alert@.service ai-digest-portal.service ai-digest-backup.service ai-digest-backup.timer ai-digest-manual.service ai-digest-manual.path ai-digest-newsletter.service ai-digest-tuesday.service ai-digest-tuesday.timer"
[[ "$(stat -c '%a %U:%G' /usr/local/sbin/ai-digest-run)" == "755 root:root" ]] || fail "ai-digest-run mode/owner"
cmp -s "$SRC/../systemd/ai-digest-run.sh" /usr/local/sbin/ai-digest-run || fail "ai-digest-run content"
for u in $UNITS; do
  [[ "$(stat -c '%a %U:%G' "/etc/systemd/system/$u")" == "644 root:root" ]] || fail "/etc/systemd/system/$u mode/owner"
  cmp -s "$SRC/../systemd/$u" "/etc/systemd/system/$u" || fail "/etc/systemd/system/$u content"
done
# verify takes the services (and so the timers they trigger); the alert template through an instance name (plan review F5).
verify_out="$(systemd-analyze verify --man=no \
  /etc/systemd/system/ai-digest-daily.service /etc/systemd/system/ai-digest-friday.service /etc/systemd/system/ai-digest-tuesday.service \
  /etc/systemd/system/ai-digest-check.service /etc/systemd/system/ai-digest-portal.service /etc/systemd/system/ai-digest-backup.service /etc/systemd/system/ai-digest-daily.timer \
  /etc/systemd/system/ai-digest-friday.timer /etc/systemd/system/ai-digest-tuesday.timer /etc/systemd/system/ai-digest-check.timer /etc/systemd/system/ai-digest-backup.timer \
  /etc/systemd/system/ai-digest-manual.service /etc/systemd/system/ai-digest-manual.path /etc/systemd/system/ai-digest-newsletter.service \
  "ai-digest-alert@ai-digest-daily.service.service" 2>&1)" || fail "systemd-analyze verify exited non-zero: $verify_out"
if grep -qE 'Unknown key|Unknown section|Failed to|not found|No such file' <<<"$verify_out"; then
  fail "systemd-analyze verify reported a problem: $verify_out"
fi
for t in daily friday tuesday check backup; do
  while IFS= read -r cal; do
    systemd-analyze calendar "$cal" >/dev/null 2>&1 || fail "systemd-analyze calendar rejects: $cal"
  done < <(sed -n 's/^OnCalendar=//p' "/etc/systemd/system/ai-digest-$t.timer")
done
pass "systemd units installed and verified"

# --- Manual-run spool (S-08): owners from the installer, then the intake on real flock, find and rm ----------------------
[[ "$(stat -c '%a %U:%G' /opt/ai-digest/manual)" == "755 root:root" ]] || fail "manual/ mode/owner"
[[ "$(stat -c '%a %u:%g' /opt/ai-digest/manual/requests)" == "700 1000:1000" ]] || fail "manual/requests mode/owner"
[[ "$(stat -c '%a %U:%G' /opt/ai-digest/manual/state)" == "755 root:root" ]] || fail "manual/state mode/owner"
# The wrapper in dry-run mode (owner check = invoking user, here root) with stub docker/systemctl; flock, find, rm are the real ones.
mrun_app="$(mktemp -d)"
mrun_stub="$(mktemp -d)"
printf '#!/bin/bash\nexit 0\n' >"$mrun_stub/docker"
printf '#!/bin/bash\ncase "$*" in *ActiveState*) echo inactive ;; *) : ;; esac\nexit 0\n' >"$mrun_stub/systemctl"
chmod 755 "$mrun_stub/docker" "$mrun_stub/systemctl"
mrun_sha="$(printf 'a%.0s' $(seq 1 40))"
mrun_setup() {
  rm -rf "$mrun_app"
  mkdir -p "$mrun_app/root/data" "$mrun_app/manual/requests" "$mrun_app/manual/state"
  chmod 755 "$mrun_app/manual" "$mrun_app/manual/state"
  chmod 700 "$mrun_app/manual/requests"
  printf 'APP_TAG=%s\n' "$mrun_sha" >"$mrun_app/deploy.env"
  : >"$mrun_app/secrets.env"
}
mrun_wrapper() {
  AI_DIGEST_RUN_DRY_RUN=1 AI_DIGEST_RUN_APP_DIR="$mrun_app" AI_DIGEST_RUN_TEST_PATH="$mrun_stub" \
    bash /usr/local/sbin/ai-digest-run manual 2>&1
}
mrun_name() { echo "build-digest.$(date +%s)-$(printf '%032x' "$1")"; }

# 1. A lock held by a scheduled run: refused at once (flock -n), not after a wait.
mrun_setup
mname="$(mrun_name 1)"
: >"$mrun_app/manual/requests/$mname"
flock "$mrun_app/.run.lock" sleep 30 &
holder=$!
sleep 1
t0=$SECONDS
code=0
mout="$(mrun_wrapper)" || code=$?
elapsed=$((SECONDS - t0))
kill "$holder" 2>/dev/null || true
wait "$holder" 2>/dev/null || true
[[ "$code" == 0 ]] || fail "manual intake with the lock held exited $code: $mout"
((elapsed <= 2)) || fail "manual intake waited ${elapsed}s for the lock (flock -n expected)"
grep -q "refused reason=scheduled-run-active" <<<"$mout" || fail "manual intake did not refuse scheduled-run-active: $mout"
grep -q 'state=refused .*reason=scheduled-run-active' "$mrun_app/manual/state/${mname#build-digest.}.state" || fail "no refused state file"
[[ ! -e "$mrun_app/manual/requests/$mname" ]] || fail "the refused request name is still there"
pass "manual intake: real flock refuses while the lock is held"

# 2. Hostile names: a FIFO, a symlink to /etc/passwd, a name with a newline and one valid request.
mrun_setup
mname="$(mrun_name 2)"
mkfifo "$mrun_app/manual/requests/fifo.1700000000-00000000000000000000000000000000"
ln -s /etc/passwd "$mrun_app/manual/requests/build-digest.1700000000-11111111111111111111111111111111"
: >"$mrun_app/manual/requests/$(printf 'fetch.1\nbuild-digest')"
: >"$mrun_app/manual/requests/$mname"
passwd_sum="$(sha256sum /etc/passwd)"
code=0
mout="$(mrun_wrapper)" || code=$?
[[ "$code" == 0 ]] || fail "manual intake with hostile entries exited $code: $mout"
[[ "$(sha256sum /etc/passwd)" == "$passwd_sum" ]] || fail "/etc/passwd changed"
[[ -z "$(find "$mrun_app/manual/requests" -mindepth 1)" ]] || fail "hostile entries or the request are left: $(ls -A "$mrun_app/manual/requests")"
grep -q 'invalid=3' <<<"$mout" || fail "intake did not count three invalid entries: $mout"
grep -q "kind=build-digest id=${mname#build-digest.} app_tag=$mrun_sha start" <<<"$mout" || fail "the valid request did not run: $mout"
[[ -f "$mrun_app/manual/state/${mname#build-digest.}.state" ]] || fail "the valid request has no state file"
grep -q 'state=done' "$mrun_app/manual/state/${mname#build-digest.}.state" || fail "the valid request did not end done"
pass "manual intake: hostile entries removed, nothing followed"

# 3. Real systemctl without systemd as PID 1: the schedule cannot be read, so the request is refused.
mrun_setup
mname="$(mrun_name 3)"
: >"$mrun_app/manual/requests/$mname"
code=0
mout="$(AI_DIGEST_RUN_DRY_RUN=1 AI_DIGEST_RUN_APP_DIR="$mrun_app" AI_DIGEST_RUN_TEST_PATH="$mrun_stub-none" \
  bash /usr/local/sbin/ai-digest-run manual 2>&1)" || code=$?
[[ "$code" == 0 ]] || fail "manual intake without systemd exited $code: $mout"
grep -q "refused reason=schedule-unknown" <<<"$mout" || fail "manual intake without systemd did not refuse schedule-unknown: $mout"
pass "manual intake: schedule unknown without systemd"
rm -rf "$mrun_app" "$mrun_stub"

enabled="$(find /etc/systemd/system -path '*.wants/*' -name 'ai-digest-*' 2>/dev/null)"
[[ -z "$enabled" ]] || fail "a unit is enabled: $enabled"
[[ ! -e /etc/systemd/system/timers.target.wants/ai-digest-daily.timer ]] || fail "daily timer is enabled"
[[ ! -e /etc/systemd/system/multi-user.target.wants/ai-digest-portal.service ]] || fail "portal service is enabled"
grep -q 'timers are not enabled' <<<"$first" || fail "installer lacks the not-enabled note"
pass "timers not enabled by the installer"

runs_out="$(as_ops runs 2>&1)" || fail "ad-ops: runs failed: $runs_out"
for t in daily friday check backup tuesday; do
  grep -qx "timer=ai-digest-$t.timer enabled=unknown active=unknown next=unknown last=unknown" <<<"$runs_out" \
    || fail "ad-ops: runs lacks the $t timer line: $runs_out"
done
code=0
as_ops "runs x" >/dev/null 2>&1 || code=$?
[[ "$code" == 2 ]] || fail "ad-ops: 'runs x' not rejected (exit $code)"
pass "ad-ops runs through the forced command: timers unknown without systemd, arguments rejected"

# Deploy history seed: absent without deploy.env; seeded PREV_TAG then APP_TAG from a deploy.env carrying both.
[[ ! -e /opt/ai-digest/deploy-history ]] || fail "deploy-history exists before any deploy.env"
seed_prev="$(printf 'b%.0s' $(seq 1 40))"
seed_app="$(printf 'c%.0s' $(seq 1 40))"
printf 'FOO=1\nAPP_TAG=%s\nPREV_TAG=%s\n' "$seed_app" "$seed_prev" >/opt/ai-digest/deploy.env
seeded="$(bash "$INSTALL_SH" 2>&1)" || fail "seeding run failed: $seeded"
grep -q "changed: /opt/ai-digest/deploy-history" <<<"$seeded" || fail "seeding run did not report the history: $seeded"
[[ "$(stat -c '%a %U:%G' /opt/ai-digest/deploy-history)" == "644 root:root" ]] || fail "deploy-history mode/owner"
[[ "$(wc -l </opt/ai-digest/deploy-history)" == 2 ]] || fail "deploy-history is not two lines: $(cat /opt/ai-digest/deploy-history)"
[[ "$(sed -n 1p /opt/ai-digest/deploy-history | cut -d' ' -f2)" == "$seed_prev" ]] || fail "deploy-history line 1 is not PREV_TAG"
[[ "$(sed -n 2p /opt/ai-digest/deploy-history | cut -d' ' -f2)" == "$seed_app" ]] || fail "deploy-history line 2 is not APP_TAG"
grep -Eq '^[0-9]{1,12} [0-9a-f]{40}$' /opt/ai-digest/deploy-history || fail "deploy-history line format"
pass "deploy-history seeded once: PREV_TAG then APP_TAG"

second="$(bash "$INSTALL_SH" 2>&1)" || fail "second run failed: $second"
grep -q "changed:" <<<"$second" && fail "second run changed something: $second"
grep -qx "install-ops: done: no changes" <<<"$second" || fail "second run: $second"
pass "second run: no changes"

# shellcheck disable=SC2086 # intentional word splitting of the fixture list
[[ "$(sha256sum $fixture)" == "$fixture_before" ]] || fail "CoiledSpring fixture files changed"
pass "CoiledSpring fixture byte-identical after both runs"

echo "ALL PASSED"
