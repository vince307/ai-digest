# Follow-ups — portal-landing-page

1. `context/foundation/prd-v2.md` FR-001 and § Access Control Changes still say the whole portal is behind login and there
   are no public pages; the shipped behaviour has the static landing at `/`. Owner amends through `/10x-prd` (plan row 2.8).
   Trigger: next /10x-prd run
2. The plan's "rewritten requests do not meet the proxy again" was wrong: Next re-runs `proxy` on the rewrite target
   (measured in the Phase 2 smoke). Solved with `LANDING_HEADER` in `src/core/portal/gate.ts`; a client can send it and
   gets the same data-free page at `/landing`. If that ever matters, replace the header with a signed or per-process mark.
   Trigger: any change that adds data to the landing page
