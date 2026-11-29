import type { ReactNode } from "react";
import { EngineState } from "@/components/reading-desk/engine-state";
import { Card } from "@/components/reading-desk/primitives";

/** The item page body over an already-read state; the page reads, this renders. `detail` and `chat` are the leaves, passed in. */
export function ItemBody({
  state,
  detail,
  chat,
}: {
  state: "ok" | "busy" | "unavailable";
  detail: ReactNode;
  chat: ReactNode;
}) {
  if (state !== "ok")
    return (
      <Card>
        <EngineState kind={state} />
      </Card>
    );
  return (
    <div className="flex flex-col gap-8 wide:flex-row wide:items-start">
      <div className="min-w-0 flex-1">{detail}</div>
      {chat !== null && <div className="w-full wide:max-w-chat wide:shrink-0">{chat}</div>}
    </div>
  );
}
