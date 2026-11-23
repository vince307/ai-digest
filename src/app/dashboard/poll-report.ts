// The manual-run poll's one report per page load (client-safe: fixed words only).
import type { ClientErrorInput } from "@/lib/client-error";

export type PollFault = { status: number } | "network";

/** Reports `kind=poll` with `http_<n>` (non-ok, never 401) or `network`, at most once per page load. */
export function createPollReporter(report: (input: ClientErrorInput) => Promise<boolean>) {
  let done = false;
  return (fault: PollFault): void => {
    if (done) return;
    if (fault !== "network" && fault.status === 401) return;
    done = true;
    void report({ kind: "poll", reason: fault === "network" ? "network" : `http_${fault.status}` });
  };
}
