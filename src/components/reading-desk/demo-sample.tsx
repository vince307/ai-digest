"use client";

import { useActionState } from "react";
import { sendDemoSampleAction } from "@/app/demo-actions";
import { Button } from "@/components/ui/button";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { MESSAGE_TONE } from "@/lib/action-message";
import { DEMO_SAMPLE_LABEL, DEMO_SAMPLE_PENDING, demoSampleMessage, type DemoSampleState } from "@/lib/demo-sample";
import { guardAction } from "@/lib/guard-action";
import { settledBy, settledFailBy } from "@/lib/settle-action";
import { useActionMessage, useRestoreFocus } from "./action-message";

// The one control of the demo strip: it posts nothing (the action takes no argument; the address is the session's).
// FR-018: „Próbka … wysłana” is the page toast, a refusal stays inline until the next press.
export function DemoSample() {
  const msg = useActionMessage("demo:sample");
  const [, formAction, pending] = useActionState(
    guardAction(
      settledBy(msg, (prev: DemoSampleState) => sendDemoSampleAction(prev), demoSampleMessage),
      settledFailBy(
        msg,
        (kind): DemoSampleState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
        demoSampleMessage,
      ),
    ),
    null,
  );
  useRestoreFocus(msg, pending);
  const shown = msg.inline;
  return (
    <form
      action={formAction}
      onSubmit={msg.start}
      className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 font-sans tracking-normal"
    >
      <div role="status" aria-live="polite" className="text-small">
        {shown?.code === "stale" && <StalePageNotice />}
        {shown && shown.code !== "stale" && <span className={MESSAGE_TONE[shown.tone]}>{shown.text}</span>}
      </div>
      <Button type="submit" variant="outline" size="sm" disabled={pending} className="min-h-11">
        {pending ? DEMO_SAMPLE_PENDING : DEMO_SAMPLE_LABEL}
      </Button>
    </form>
  );
}
