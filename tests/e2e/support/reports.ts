// The one definition of „a client error report” for specs that wait for or count reports: `POST /api/client-error`
// whose body is not the mass-thumbnail report (kind `thumb`), which a page with failing thumbnails may add on its own.
import type { Request } from "@playwright/test";

const REPORT_PATH = "/api/client-error";

export function isErrorReport(request: Request): boolean {
  if (new URL(request.url()).pathname !== REPORT_PATH || request.method() !== "POST") return false;
  try {
    return (request.postDataJSON() as { kind?: unknown } | null)?.kind !== "thumb";
  } catch {
    return true;
  }
}
