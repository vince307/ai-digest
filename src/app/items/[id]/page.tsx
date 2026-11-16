import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { chatAvailability } from "../../../core/chat/guards";
import { fakeAccepted } from "../../../core/chat/query-source";
import { listThreads, readThread } from "../../../core/db/chat";
import { formatWarsawTime } from "../../../core/status/format";
import { readItem, type ItemDetail } from "../../../core/status/items";
import { requireSession } from "../../session";
import { ChatPane } from "./chat/chat-pane";
import type { AvailabilityView, ChatPaneProps } from "./chat/types";
import { ItemDetailView } from "./item-detail";

/** `?thread=<id>`: a positive integer, else none. */
function threadParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
}

function chatProps(itemId: string, thread: number | null, item: ItemDetail, now: Date): ChatPaneProps {
  const env = process.env;
  const fake = fakeAccepted(env);
  const avail = chatAvailability(env, item, now, { fake, claudeExecutable: fake ? null : undefined });
  const availability: AvailabilityView =
    avail.state === "window" || avail.state === "paused"
      ? { state: avail.state, until: avail.until ? formatWarsawTime(avail.until) : null }
      : { state: avail.state };
  const threads = listThreads(env, itemId);
  // The first thread in store order (pinned, then newest) is the default; another item's or an unknown id selects none.
  const wanted = thread ?? threads[0]?.id ?? null;
  const view = wanted !== null && threads.some((t) => t.id === wanted) ? readThread(env, wanted, now) : null;
  return {
    itemId,
    threads: threads.map((t) => ({ id: t.id, title: t.title, pinned: t.pinned })),
    selected: view && {
      id: view.thread.id,
      title: view.thread.title,
      pinned: view.thread.pinned,
      turns: view.turns.map((t) => ({
        id: t.user.id,
        question: t.user.content,
        answers: t.versions.map((v) => ({ id: v.id, content: v.content, status: v.status })),
      })),
    },
    availability,
  };
}

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass for one item. */
async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireSession();
  const { id } = await params;
  const now = new Date();
  const result = readItem(process.env, id, now);
  // The proxy answers 404 for an unknown id before rendering; this is the safety net for an item that vanished since.
  if (result.state === "not_found") notFound();
  if (result.state !== "ok")
    return (
      <Card>
        <EngineState kind={result.state} />
      </Card>
    );
  const { thread } = await searchParams;
  const chat = chatProps(id, threadParam(thread), result.item, now);
  return (
    <div className="flex flex-col gap-8 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1">
        <ItemDetailView item={result.item} />
      </div>
      <div className="w-full xl:max-w-chat xl:shrink-0">
        <ChatPane {...chat} />
      </div>
    </div>
  );
}

export default function ItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <AppShell active="/items">
      <Link href="/items" className="mb-6 inline-flex min-h-11 items-center text-small underline underline-offset-4">
        ← Materiały
      </Link>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie materiału…" />
          </Card>
        }
      >
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}
