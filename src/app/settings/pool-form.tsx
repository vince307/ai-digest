"use client";

import { useActionState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatTokens, formatUsd, tokensOrDash } from "@/lib/usage-format";
import { guardAction } from "@/lib/guard-action";
import { savePoolAction } from "./actions";
import { settingsFail } from "./fail";
import { POOL_INTRO, USD_NOTE } from "./copy";
import { settled, settledFail } from "./settle";
import { FormFooter, FormMessage } from "./form-message";
import type { DemoPoolView, PoolView, SettingsFormState } from "./types";

// DESIGN-GAP 18: the kit has no pool control; two number fields with labels above (the kit's form rule), the allowed
// range under each, and today's use beside the day pool are chosen here (change.md DESIGN-GAP usage-metering).
// `readOnly` (a demo visitor): the pool is a `DemoPoolView` whose `today` has no USD field; controls disabled, no action bound.
export function PoolForm({ pool, readOnly = false }: { pool: PoolView | DemoPoolView; readOnly?: boolean }) {
  const msg = useActionMessage("settings:pool");
  const [, formAction, pending] = useActionState<SettingsFormState, FormData>(
    guardAction(settled(msg, savePoolAction), settledFail(msg, settingsFail)),
    null,
  );
  useRestoreFocus(msg, pending);
  const [threadLo, threadHi] = pool.bounds.thread;
  const [dayLo, dayHi] = pool.bounds.day;
  return (
    <form action={readOnly ? undefined : formAction} onSubmit={readOnly ? undefined : msg.start} className="space-y-4">
      <p className="text-small text-text-muted">{POOL_INTRO}</p>
      <div className="grid gap-4 narrow:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="pool-thread" className="text-small font-semibold">
            Pula jednej rozmowy (tokeny)
          </label>
          <Input
            id="pool-thread"
            name="thread"
            type="number"
            inputMode="numeric"
            min={threadLo}
            max={threadHi}
            step={1}
            required
            disabled={readOnly}
            defaultValue={pool.thread}
            className="min-h-11"
            aria-describedby="pool-thread-hint"
          />
          <p id="pool-thread-hint" className="text-small text-text-muted">
            Od {formatTokens(threadLo)} do {formatTokens(threadHi)}, nie więcej niż pula dzienna.
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor="pool-day" className="text-small font-semibold">
            Pula dzienna (tokeny)
          </label>
          <Input
            id="pool-day"
            name="day"
            type="number"
            inputMode="numeric"
            min={dayLo}
            max={dayHi}
            step={1}
            required
            disabled={readOnly}
            defaultValue={pool.day}
            className="min-h-11"
            aria-describedby="pool-day-hint"
          />
          <p id="pool-day-hint" className="text-small text-text-muted">
            Od {formatTokens(dayLo)} do {formatTokens(dayHi)}.
          </p>
        </div>
      </div>
      <p className="text-small text-text-muted" data-pool-today>
        {pool.today === null
          ? "Dzisiejsze zużycie: niedostępne."
          : `Dziś zużyto ${tokensOrDash(pool.today)} z ${formatTokens(pool.day)} tokenów${
              "costUsd" in pool.today && pool.today.calls > 0 && pool.today.unmeasured < pool.today.calls
                ? `, ${formatUsd(pool.today.costUsd)}`
                : ""
            }${"costUsd" in pool.today ? ` (${USD_NOTE})` : ""}.`}
        {pool.source === "default" ? " Rozmiary wbudowane." : ""}
      </p>
      <FormFooter message={readOnly ? <ReadOnlyNote /> : <FormMessage state={msg.inline} />}>
        <Button type="submit" disabled={pending || readOnly} className="min-h-11">
          {pending ? "Zapisywanie…" : "Zapisz pulę"}
        </Button>
      </FormFooter>
    </form>
  );
}
