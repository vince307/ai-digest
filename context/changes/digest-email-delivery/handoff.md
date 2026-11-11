# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-tdd digest-email-delivery phase 2` step of autonomous run `2026-11-11-s05-s08-s06`. Phase 2 is
committed (`3c7ded5`): migration 0006, send-state store methods and the sent-week build guard, test-first. The next agent
must not get wrong: `beginSend` returns `{ state, previous }` in both modes (`fresh | sent | uncertain | missing`);
Phase 3 calls it with `auto` or `explicit`, restores `previous` on a certain failure, and `transport.verify()` comes
before it (plan-review F1: `isCertainlyUndelivered` is false for `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` without a 4xx/5xx
`responseCode`).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | Phase 1 `445b3b5`, Phase 2 `3c7ded5`, plus the docs commit carrying this handoff |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (orchestrator owns status) |
| `## Progress` rows remaining | 23 (`grep -c '^- \[ \]' plan.md`); rows 2.1–2.4 ticked with `3c7ded5`, 2.5 and 1.6 `[reviewer]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/migrations/0006_send_started.sql` | `ALTER TABLE digests ADD COLUMN send_started_at TEXT;` |
| `src/core/db/digests.ts` | `digest`, `beginSend`, `markSent`, `restoreSendStarted`, `unsentOlder`; types `DigestRow`, `SendState`, `BeginSendResult` |
| `src/core/run-build-digest.ts` | guard inside the build transaction, before `eligible`/`saveDigest`/`claim`; prints `build-digest: week=<W> already sent; nothing added`, exit 0 |
| `src/core/db/db.test.ts` | `applies 0006 to a populated v5 database...`; `user_version` pins 5 → 6, migrate counts +1, newer-than-code uses 8 |
| `src/core/db/digests.test.ts` | `describe("send state")`, 9 tests |
| `src/core/run-build-digest.test.ts` | `describe("sent-week rule")`, 3 tests |
| `src/core/run-fetch.test.ts` | tsx `user_version` pin 5 → 6 |
| `context/changes/digest-email-delivery/plan.md`, `handoff.md` | Progress rows, this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub store methods with wrong values, no 0006, no guard; sandbox disabled) | 17 failed; first store assertion: `AssertionError: expected { state: 'missing', previous: null } to deeply equal { state: 'fresh', previous: null }`; migration: `expected 5 to be 6`; with only 0006 added the guard cases fail: `AssertionError: expected [ …(2) ] to deeply equal [ Array(1) ]` |
| GREEN | `src/core/db`, `run-build-digest.test.ts`, `run-fetch.test.ts` pass |
| Break (a) `UPDATE digests SET sent_at = NULL;` appended to 0006 | red: the populated-v5 proof only (fresh-open case stays green, so the proof compares data); restored |
| Break (b) `beginSend` auto ignoring the marker | red: `auto beginSend on an uncertain week...`; restored |
| Break (c) guard on `sent_at` only | red: `a week with only send_started_at set is guarded the same way`; restored |
| Break (d) guard after `claim` | red: both sent-week cases (the claim commits although the file is not rewritten); restored |
| Meta-check | (a) proves the real 0006 data path, not just the schema; (d) shows the guard must sit before the claim |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 39 files / 773 tests passed (baseline 38 / 749; Phase 1 +1 file +11; Phase 2 +13 tests, +0 files) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-tdd digest-email-delivery phase 3`

## 5. Open

- Rows 1.6 and 2.5 `[reviewer]`: not mine.
- Phase 4 `[human]` rows 4.12–4.15 as in the plan; follow-ups the plan closes in Phase 4 as before.
- Phase 3 is the largest; split after `smtp.ts` + `smtp.test.ts` if the agent nears its context limit.
- AGENTS.md says nothing yet about 0006 / `send_started_at`: Phase 4 seam sweep (4.4) owns it.
- Vitest must run with the sandbox disabled (tsx entry-point cases fail inside it).
- No `DESIGN-GAP`; no `lessons.md`.

## 6. Autonomous decisions

1. **Manual-gate / commit-message / dirty-path prompts, mixed phase**: migration SQL written inline, phase keeps
   `Driver: tdd`; manual gate skipped (only a `[reviewer]` row); proposed message accepted; planned set only staged;
   stopped after this phase. Would change: an unrelated dirty path appearing.
2. **`beginSend` result shape**: `{ state, previous }` in both modes (the plan said auto returns the state, explicit
   the previous marker); a missing week returns `missing` and writes nothing in both modes; it runs in an immediate
   transaction. `at` is a `Date`, like the other store methods. Would change: Phase 3 needing another shape.
3. **`change.md` status not touched** (orchestrator owns it).
4. **"Newer than the code" test** uses version 8 (was 7): margin above 6 and a future 0007.
