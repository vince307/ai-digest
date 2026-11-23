import { Suspense } from "react";
import { headers } from "next/headers";
import { CRASH_HEADER, crashMode } from "../../core/portal/e2e-crash";
import { ClientCrash } from "./e2e-crash-client";

async function Probe() {
  const mode = crashMode(process.env, (await headers()).get(CRASH_HEADER));
  if (mode === "server") throw new Error("e2e server crash");
  if (mode === "client") return <ClientCrash />;
  return null;
}

/**
 * E2E-only crash probe: renders nothing unless `crashMode` says so, which needs `crashAccepted(env)` (flag,
 * `AI_DIGEST_E2E_DIR`, engine root inside it) AND the request header. Its own Suspense keeps the `headers()` read out
 * of the page's prerendered shell.
 */
export function E2eCrashProbe() {
  return (
    <Suspense fallback={null}>
      <Probe />
    </Suspense>
  );
}
