// Runs once when the Node server starts; prints the portal's config verdict (names only, never a value).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logStartup } = await import("./core/portal/startup");
  logStartup(process.env);
}

// Every unhandled request error leaves one `portal: request_error` line (no message, no URL).
export async function onRequestError(
  error: unknown,
  _request: unknown,
  context: { routeType?: unknown; routePath?: unknown },
): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logRequestError } = await import("./core/portal/request-error");
  logRequestError(error, context);
}
