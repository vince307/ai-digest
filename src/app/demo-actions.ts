"use server";

import { sendDemoSample, type SampleResult } from "../core/demo/sample";
import type { DemoSampleState } from "../lib/demo-sample";
import { requireDemo } from "./session";

const ANSWER: Record<SampleResult["result"], NonNullable<DemoSampleState>> = {
  sent: { tone: "ok", code: "sent" },
  refused: { tone: "warning", code: "session" },
  capped: { tone: "warning", code: "contact" },
  failed: { tone: "error", code: "failed" },
  uncertain: { tone: "warning", code: "failed" },
  busy: { tone: "error", code: "busy" },
  none: { tone: "warning", code: "none" },
};

/**
 * The only demo action. It takes no argument: the address comes from the session row behind the demo cookie, never from
 * the request. `requireDemo()` first (an owner or a guest is redirected before anything runs).
 */
export async function sendDemoSampleAction(_prev: DemoSampleState): Promise<DemoSampleState> {
  const session = await requireDemo();
  void _prev; // the state is only the `useActionState` shape; nothing of it is read
  const r = await sendDemoSample({ env: process.env, sessionToken: session.cookie.value });
  if (r.result === "capped") return { tone: "warning", code: r.reason };
  return ANSWER[r.result];
}
