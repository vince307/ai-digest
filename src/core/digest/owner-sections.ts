/**
 * The two owner-facing section titles of a digest; the list mail and the demo sample strip them by these exact
 * headings. Kept apart from `render.ts` so a mail module needs no `summarise/input` (which reads prompt files through
 * `import.meta`) and the portal's page bundles stay clear of it (`settings-imports.test.ts`).
 */
export const NO_TRANSCRIPT_TITLE = "⚠️ Bez transkryptu";
export const SOURCES_FAILING_TITLE = "⚠️ Źródła z błędami";
