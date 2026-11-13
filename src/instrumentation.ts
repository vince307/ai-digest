// Runs once when the Node server starts; prints the portal's config verdict (names only, never a value).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logStartup } = await import("./core/portal/startup");
  logStartup(process.env);
}
