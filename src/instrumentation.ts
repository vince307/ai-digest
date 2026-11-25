// Runs once when the Node server starts; prints the portal's config verdict (names only, never a value) and installs the
// process listeners once (`route=process` request_error lines; pending dedup and limiter counts flushed at exit).
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logStartup } = await import("./core/portal/startup");
  logStartup(process.env);
  const { installProcessHandlers } = await import("./core/portal/process-handlers");
  installProcessHandlers();
}

// Every unhandled request error leaves one `portal: request_error` line (no message, no URL).
export async function onRequestError(
  error: unknown,
  request: unknown,
  context: { routeType?: unknown; routePath?: unknown },
): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logRequestError } = await import("./core/portal/request-error");
  const { callerFromCookieHeader } = await import("./core/portal/caller");
  const cookie = (request as { headers?: { cookie?: string | string[] } } | null)?.headers?.cookie;
  logRequestError(error, context, undefined, callerFromCookieHeader(cookie));
}
