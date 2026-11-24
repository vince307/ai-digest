// Stop of a running stream, shared by the chat, share and preview hooks (client-safe).
// The stopping flag goes up before the stop action, so the stream's own end is read as `stopped`, not as a fault.

export interface StopArgs {
  abort: AbortController;
  turnId: string | null;
  stopping: { current: boolean };
  stopAction: (turnId: string) => Promise<unknown>;
  report: (e: unknown) => void;
}

export async function performStop({ abort, turnId, stopping, stopAction, report }: StopArgs): Promise<void> {
  stopping.current = true;
  try {
    if (turnId) {
      try {
        await stopAction(turnId);
      } catch (e) {
        // `report` rethrows Next control flow (a redirect after the session expired); the abort below still runs.
        report(e);
      }
    }
  } finally {
    abort.abort();
  }
}
