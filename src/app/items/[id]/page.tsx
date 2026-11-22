import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EngineState } from "@/components/reading-desk/engine-state";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { readItem } from "../../../core/status/items";
import { requireSession } from "../../session";
import { ChatPane } from "./chat/chat-pane";
import { chatProps } from "./chat-props";
import { ItemDetailView } from "./item-detail";

/** `?thread=<id>`: a positive integer, else none. */
function threadParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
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
  const chat = chatProps(process.env, id, threadParam(thread), result.item, now);
  return (
    <div className="flex flex-col gap-8 wide:flex-row wide:items-start">
      <div className="min-w-0 flex-1">
        <ItemDetailView item={result.item} />
      </div>
      <div className="w-full wide:max-w-chat wide:shrink-0">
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
