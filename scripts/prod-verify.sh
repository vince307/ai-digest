#!/usr/bin/env bash
# Verifies that production runs exactly the given commit: `ad-ops status` must show app_tag=<sha> and image_present=yes.
# Usage: scripts/prod-verify.sh <40-hex sha>   (PROD_VERIFY_CMD proposal, deploy/README.md § 13)
# Portal rule (F-01): when `ad-ops status` reports portal=enabled, the portal must also be active, on the wanted tag
# and healthy (portal_active=active portal_tag=<sha> portal_health=healthy), else exit 1. A missing `portal=` line (the
# server still runs the old ad-ops) or any other value is "not enabled": notice on stderr, exit 0, so production verify
# stays green until the maintainer reinstalls deploy/ and enables the portal. The deploy only reports portal health; this
# is the one place an unhealthy enabled portal fails the release.
# Readiness rule: with the portal enabled and healthy on the tag, `portal_ready=` is read too (a missing line, an old
# ad-ops-root: notice, exit unchanged). `portal_ready=no` is classified by who can fix it, with two explicit allowlists
# (anything not on them is the image's): EXTERNAL (portal.env, the state dir, the disk: a rollback cannot fix it) is a
# problem token that is a config name (^[A-Z][A-Z0-9_]*$), `db=not_configured`, `db=busy`,
# `db=SQLITE_{CANTOPEN*,READONLY*,FULL,IOERR*,CORRUPT*,NOTADB,PERM}` or `db=E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,
# NOTDIR}`; every other token (`db=SQLITE_ERROR`, `db=MIGRATION_FAILED`, `db=ERR_*`, `db=DB_TOO_NEW`, `db=other`,
# anything unknown) is the image's: exit 1 (rollback). Only external tokens: an `EXTERNAL: ...` line on stdout, exit 3.
# `portal_ready=unknown|unsupported` (the route silent or absent) is the image's only when `<want>` ships the route:
# `git cat-file -e <want>:src/app/api/health/ready/route.ts` (in the repo root; PROD_VERIFY_GIT replaces `git`, like
# PROD_DEPLOY_GH in prod-deploy.sh) present -> exit 1; absent -> a notice (image predates the route) and the exit is
# unchanged; `<want>` not in the local repo, or git failing -> exit 5, because the local checkout cannot tell.
# Chat rule (OB-149, only when the readiness route answered `yes` or `no`): the five keys `portal_chat`,
# `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`, `portal_share_db` are classified one by one and merged with
# the readiness tokens: any image fault -> exit 1; else any external -> one `EXTERNAL:` line, exit 3; else notices, exit 0.
# Image: `portal_chat_bin=missing`, `portal_chat_reason=no_binary`, a store word that is not quiet, external or
# DB_TOO_NEW. External: `portal_chat_reason=api_key`, `portal_chat=fake`, a store word on the `db=` external list.
# Quiet: `disabled`+`no_token` (the owner's choice: a dark chat never fails a release), `ok`, `absent`, `DB_TOO_OLD`.
# Store rule (OB-177, OB-178): `portal_settings_db`, `portal_usage_db` are read after the chat keys, outside the five (both
# missing: one notice, nothing else changes) and classified with the same store words; `portal_usage_db=write_fault` is
# external (exit 3, no rollback), `DB_TOO_NEW` and `unknown` a notice, an unlisted word the image's.
# Any key missing (old ad-ops-root): one notice, chat not checked; `unknown` (old image), `reason=error`, `DB_TOO_NEW`
# and any unlisted word of the three chat keys: a notice, exit unchanged.
# Landing rule (OB-215, after the readiness rule): `portal_landing=` (what a visitor without a session gets at `/`) is
# read too. A missing line (old ad-ops-root) or `unknown`: notice, exit unchanged; `ok`: quiet. A failing word
# (`status_<n>|no_marker|shared_cache`) is the image's only when `<want>` ships the landing check, i.e. `git show
# <want>:src/app/landing/landing-header.tsx` has `className="login" href="/login"` and `<want>:src/proxy.ts` has
# `private, no-store` (PROD_VERIFY_GIT as above): present -> exit 1; absent (an image from before the Signal landing,
# whose `/` is a redirect to /login) -> notice, exit unchanged; `<want>` not in the local repo -> exit 5. So the
# verify of a rollback target or an old image can never read a false exit 1 from this word.
# Exit 0 match; 1 mismatch, image absent, status failed on the server, or a readiness fault the image can cause or fix;
# 2 usage; 3 external fault (portal.env, state dir, disk: fix by hand, no rollback); 4 ad-ops unreachable;
# 5 cannot classify (the local repo does not know <want>: `git fetch`, then verify again; no rollback).
set -euo pipefail

# shellcheck source=scripts/prod-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/prod-common.sh"

if (($# != 1)) || ! is_sha "$1"; then
  echo "usage: prod-verify.sh <40-hex commit sha>" >&2
  exit 2
fi
want="$1"
read -r -a GIT <<<"${PROD_VERIFY_GIT:-git}"
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROUTE_PATH="src/app/api/health/ready/route.ts"

# ships_ready_route: 0 <want> has the readiness route, 1 it has not, 5 the local repo cannot say.
ships_ready_route() {
  "${GIT[@]}" -C "$repo_root" cat-file -e "$want^{commit}" >/dev/null 2>&1 || return 5
  "${GIT[@]}" -C "$repo_root" cat-file -e "$want:$ROUTE_PATH" >/dev/null 2>&1 && return 0
  return 1
}

# ships_landing: 0 <want> ships the landing (header link and the proxy's cache header), 1 it does not, 5 cannot say.
ships_landing() {
  local header proxy
  "${GIT[@]}" -C "$repo_root" cat-file -e "$want^{commit}" >/dev/null 2>&1 || return 5
  header="$("${GIT[@]}" -C "$repo_root" show "$want:src/app/landing/landing-header.tsx" 2>/dev/null)" || return 1
  proxy="$("${GIT[@]}" -C "$repo_root" show "$want:src/proxy.ts" 2>/dev/null)" || return 1
  [[ "$header" == *'className="login" href="/login"'* && "$proxy" == *'private, no-store'* ]] && return 0
  return 1
}

# chat_class <key> <word>: quiet|notice|external|image for one chat key (OB-149; anything not listed is a notice,
# except a store word the lists do not know, which is the image's).
chat_class() {
  local key="$1" w="$2"
  [[ "$w" == unknown ]] && { echo notice; return; }
  case "$key" in
    portal_chat)
      case "$w" in enabled | disabled) echo quiet ;; fake) echo external ;; *) echo notice ;; esac
      ;;
    portal_chat_reason)
      case "$w" in none | no_token) echo quiet ;; api_key) echo external ;; no_binary) echo image ;; *) echo notice ;; esac
      ;;
    portal_chat_bin)
      case "$w" in found) echo quiet ;; missing) echo image ;; *) echo notice ;; esac
      ;;
    *)
      if [[ "$w" == ok || "$w" == absent || "$w" == DB_TOO_OLD ]]; then
        echo quiet
      elif [[ "$key" == portal_usage_db && "$w" == write_fault ]]; then
        # the usage write breaker is closed: the disk or the file, not the image (OB-178)
        echo external
      elif [[ "$w" == DB_TOO_NEW ]]; then
        echo notice
      elif [[ "$w" == not_configured || "$w" == busy || "$w" =~ ^SQLITE_(CANTOPEN|READONLY|IOERR|CORRUPT)(_[A-Z_]+)?$ ||
        "$w" =~ ^SQLITE_(FULL|NOTADB|PERM)$ || "$w" =~ ^E(ACCES|PERM|ROFS|NOSPC|DQUOT|IO|NOENT|NOTDIR)$ ]]; then
        echo external
      else
        echo image
      fi
      ;;
  esac
}

image_fault=0
external=()
rc=0
status="$(ops_or_exit status)" || rc=$?
if ((rc != 0)); then
  echo "error: ad-ops status exited $rc" >&2
  ((rc == EXIT_NO_ACCESS)) && exit "$EXIT_NO_ACCESS"
  exit 1
fi
tag="$(app_tag_of "$status")"
present="$(sed -n 's/^image_present=//p' <<<"$status" | tail -n 1)"
if [[ "$tag" != "$want" || "$present" != "yes" ]]; then
  echo "prod-verify: app_tag=${tag:-missing} image_present=${present:-missing} (wanted $want, image_present=yes)" >&2
  exit 1
fi
portal="$(sed -n 's/^portal=//p' <<<"$status" | tail -n 1)"
if [[ "$portal" == enabled ]]; then
  p_active="$(sed -n 's/^portal_active=//p' <<<"$status" | tail -n 1)"
  p_tag="$(sed -n 's/^portal_tag=//p' <<<"$status" | tail -n 1)"
  p_health="$(sed -n 's/^portal_health=//p' <<<"$status" | tail -n 1)"
  if [[ "$p_active" != active || "$p_tag" != "$want" || "$p_health" != healthy ]]; then
    echo "prod-verify: portal=enabled portal_active=${p_active:-missing} portal_tag=${p_tag:-missing} portal_health=${p_health:-missing} (wanted $want, active, healthy)" >&2
    exit 1
  fi
  p_ready="$(sed -n 's/^portal_ready=//p' <<<"$status" | tail -n 1)"
  p_problems="$(sed -n 's/^portal_problems=//p' <<<"$status" | tail -n 1)"
  if [[ -z "$p_ready" ]]; then
    echo "prod-verify: portal_ready missing (ad-ops-root not reinstalled yet); readiness not checked" >&2
  elif [[ "$p_ready" == unknown || "$p_ready" == unsupported ]]; then
    rc=0
    ships_ready_route || rc=$?
    if ((rc == 1)); then
      echo "prod-verify: readiness not available in $want (image predates the readiness route)" >&2
    elif ((rc == 5)); then
      echo "prod-verify: cannot tell whether $want ships the readiness route (commit not in the local repo)" >&2
      exit 5
    else
      echo "prod-verify: portal_ready=$p_ready portal_problems=${p_problems:-missing} (the image ships the readiness route)" >&2
      exit 1
    fi
  else
    if [[ "$p_ready" != yes ]]; then
      IFS=, read -ra tokens <<<"${p_problems:-unknown}"
      for t in "${tokens[@]}"; do
        if [[ "$t" =~ ^[A-Z][A-Z0-9_]*$ || "$t" == db=not_configured || "$t" == db=busy ||
          "$t" =~ ^db=SQLITE_(CANTOPEN|READONLY|IOERR|CORRUPT)(_[A-Z_]+)?$ || "$t" =~ ^db=SQLITE_(FULL|NOTADB|PERM)$ ||
          "$t" =~ ^db=E(ACCES|PERM|ROFS|NOSPC|DQUOT|IO|NOENT|NOTDIR)$ ]]; then
          continue
        fi
        image_fault=1
      done
      if ((image_fault)); then
        echo "prod-verify: portal_ready=$p_ready portal_problems=${p_problems:-missing} (the image can cause or fix this)" >&2
      else
        external+=("portal_ready=$p_ready portal_problems=$p_problems")
      fi
    fi
    # Chat rule (OB-149): the route answered (yes|no), so the five chat keys are read and merged with the readiness result.
    keys=(portal_chat portal_chat_reason portal_chat_bin portal_chat_db portal_share_db)
    cvals=()
    chat_missing=0
    for k in "${keys[@]}"; do
      v="$(sed -n "s/^$k=//p" <<<"$status" | tail -n 1)"
      cvals+=("$v")
      [[ -n "$v" ]] || chat_missing=1
    done
    if ((chat_missing)); then
      echo "prod-verify: portal_chat keys missing (ad-ops-root not reinstalled yet); chat not checked" >&2
    else
      for i in "${!keys[@]}"; do
        k="${keys[$i]}"
        v="${cvals[$i]}"
        case "$(chat_class "$k" "$v")" in
          image)
            echo "prod-verify: $k=$v (the image can cause or fix this)" >&2
            image_fault=1
            ;;
          external) external+=("$k=$v") ;;
          notice) echo "prod-verify: $k=$v (not classified; chat state noted, exit unchanged)" >&2 ;;
        esac
      done
    fi
    # Store rule (OB-177, OB-178): `portal_settings_db` and `portal_usage_db` are read outside `keys` (an old ad-ops-root
    # prints neither: one notice, the chat keys above are checked all the same) and classified like the other store words;
    # `portal_usage_db=write_fault` is external.
    skeys=(portal_settings_db portal_usage_db)
    svals=()
    store_missing=0
    for k in "${skeys[@]}"; do
      v="$(sed -n "s/^$k=//p" <<<"$status" | tail -n 1)"
      svals+=("$v")
      [[ -n "$v" ]] || store_missing=1
    done
    if ((store_missing)); then
      echo "prod-verify: portal_settings_db and portal_usage_db missing (ad-ops-root not reinstalled yet); stores not checked" >&2
    else
      for i in "${!skeys[@]}"; do
        k="${skeys[$i]}"
        v="${svals[$i]}"
        case "$(chat_class "$k" "$v")" in
          image)
            echo "prod-verify: $k=$v (the image can cause or fix this)" >&2
            image_fault=1
            ;;
          external) external+=("$k=$v") ;;
          notice) echo "prod-verify: $k=$v (not classified; store state noted, exit unchanged)" >&2 ;;
        esac
      done
    fi
    # M-3 store keys (audit-m3-fixes OB-347): the same rule as `portal_settings_db`, its own single missing-keys notice.
    mkeys=(portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db)
    mvals=()
    m_missing=0
    for k in "${mkeys[@]}"; do
      v="$(sed -n "s/^$k=//p" <<<"$status" | tail -n 1)"
      mvals+=("$v")
      [[ -n "$v" ]] || m_missing=1
    done
    if ((m_missing)); then
      echo "prod-verify: ${mkeys[*]} missing (ad-ops-root not reinstalled yet); M-3 stores not checked" >&2
    else
      for i in "${!mkeys[@]}"; do
        k="${mkeys[$i]}"
        v="${mvals[$i]}"
        case "$(chat_class "$k" "$v")" in
          image)
            echo "prod-verify: $k=$v (the image can cause or fix this)" >&2
            image_fault=1
            ;;
          external) external+=("$k=$v") ;;
          notice) echo "prod-verify: $k=$v (not classified; store state noted, exit unchanged)" >&2 ;;
        esac
      done
    fi
    # Demo store key (OB-436): its own group after the M-3 four, the same rule, its own single missing-key notice.
    dkeys=(portal_demo_db)
    dvals=()
    d_missing=0
    for k in "${dkeys[@]}"; do
      v="$(sed -n "s/^$k=//p" <<<"$status" | tail -n 1)"
      dvals+=("$v")
      [[ -n "$v" ]] || d_missing=1
    done
    if ((d_missing)); then
      echo "prod-verify: ${dkeys[*]} missing (ad-ops-root not reinstalled yet); demo store not checked" >&2
    else
      for i in "${!dkeys[@]}"; do
        k="${dkeys[$i]}"
        v="${dvals[$i]}"
        case "$(chat_class "$k" "$v")" in
          image)
            echo "prod-verify: $k=$v (the image can cause or fix this)" >&2
            image_fault=1
            ;;
          external) external+=("$k=$v") ;;
          notice) echo "prod-verify: $k=$v (not classified; store state noted, exit unchanged)" >&2 ;;
        esac
      done
    fi
    if ((image_fault)); then
      exit 1
    fi
    if ((${#external[@]})); then
      echo "EXTERNAL: ${external[*]}"
      echo "prod-verify: external portal fault (portal.env, state dir, disk or chat configuration), no rollback" >&2
      exit 3
    fi
  fi
  p_landing="$(sed -n 's/^portal_landing=//p' <<<"$status" | tail -n 1)"
  if [[ -z "$p_landing" ]]; then
    echo "prod-verify: portal_landing missing (ad-ops-root not reinstalled yet); landing not checked" >&2
  elif [[ "$p_landing" == ok ]]; then
    :
  elif [[ "$p_landing" == predates ]]; then
    # The image carries no prerendered landing (an image from before the Signal header): not this image's fault.
    echo "prod-verify: portal_landing=predates (the image predates the landing; not checked)" >&2
  elif [[ "$p_landing" =~ ^(no_marker|shared_cache|status_[0-9]{3})$ ]]; then
    rc=0
    ships_landing || rc=$?
    if ((rc == 1)); then
      echo "prod-verify: portal_landing=$p_landing ($want predates the landing check)" >&2
    elif ((rc == 5)); then
      echo "prod-verify: cannot tell whether $want ships the landing check (commit not in the local repo)" >&2
      exit 5
    else
      echo "prod-verify: portal_landing=$p_landing (the image serves /)" >&2
      exit 1
    fi
  else
    echo "prod-verify: portal_landing=unknown (landing not checked)" >&2
  fi
else
  echo "prod-verify: portal not enabled (portal=${portal:-missing})" >&2
fi
echo "prod-verify: ok $want"
