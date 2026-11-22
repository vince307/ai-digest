# Follow-ups — signal-portal-settings

1. **Pill „✓ N aktywnych źródeł”** on the /sources head (package) is not built: the count lives inside the Suspense
   boundary of `Sources` and its Polish plurals are ours (DESIGN-GAP).
   Trigger: the owner asks for it.
2. **Sources code leftovers (F9)**: `logEvent` dedup in `src/app/sources/actions.ts`, a `not_listed` refusal that does
   not revalidate, and the duplicated YAML mapping in `src/core/status/sources.ts`.
   Trigger: the next edit of `src/app/sources/actions.ts` or `src/core/status/sources.ts`.
3. **Active row / scroll-spy in the /settings index**: the index has hover and focus states only (`:target` is not
   reliable after scrolling).
   Trigger: the owner asks for it.
4. **„Full radius scale” closed as not needed**: no view here needs a 16 px class besides `rounded-2xl` (dialog).
   Trigger: a later view needing a 16 px radius class other than `rounded-2xl`.
5. **[human] Rule files outside this change**: profile § 6 (`context/foundation/autonomous-run.md`) still names the
   2026-11-14 board, and `context/foundation/test-stack.md` § E2E does not name `tests/e2e/support/test.ts` (skills own
   those files).
   Trigger: the next `/10x-autonomous-run --setup` or `/10x-e2e-setup`.
6. **`ConfirmDelete` trigger variant is fixed to `quiet-destructive`** (impl-review F7): every caller gets the quiet
   „Usuń”; `RemoveSource` is the only caller today.
   Trigger: a second caller of `ConfirmDelete` (then add a `triggerVariant` prop).
