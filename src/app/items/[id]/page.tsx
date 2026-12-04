import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { readItem } from "../../../core/status/items";
import { requireReader } from "../../session";
import { ItemBody } from "./item-body";
import { DemoStrip } from "@/components/reading-desk/demo-strip";
import { ChatPane } from "./chat/chat-pane";
import { ExampleChat } from "./example-chat";
import { chatForRole } from "./reader-chat";
import { chatProps } from "./chat-props";
import { ItemDetailView } from "./item-detail";

/** `?thread=<id>`: a positive integer, else none. */
function threadParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
}

/**
 * The only reader of the engine on this page: a request-time, session-checked, read-only pass for one item. The shell
 * is rendered here, after the guard, because its nav depends on the role the guard returned (plan-review F5). A guest
 * reads the item without the chat pane (DESIGN-GAP 4: the kit has no guest view; the pane is simply absent).
 */
async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { role } = await requireReader();
  const { id } = await params;
  const now = new Date();
  const result = readItem(process.env, id, now);
  // The proxy answers 404 for an unknown id before rendering; this is the safety net for an item that vanished since.
  if (result.state === "not_found") notFound();
  const { thread } = await searchParams;
  const body =
    result.state !== "ok" ? (
      <ItemBody state={result.state} detail={null} chat={null} />
    ) : (
      <ItemBody
        state="ok"
        detail={<ItemDetailView item={result.item} />}
        chat={chatForRole(
          role,
          () => (
            <ChatPane {...chatProps(process.env, id, threadParam(thread), result.item, now)} />
          ),
          () => (
            <ExampleChat />
          ),
        )}
      />
    );
  return (
    <AppShell active="/items" role={role}>
      {role === "demo" && <DemoStrip />}
      <Link href="/items" className="mb-6 inline-flex min-h-11 items-center text-small underline underline-offset-4">
        ← Materiały
      </Link>
      {body}
    </AppShell>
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
    <Suspense
      fallback={
        <AppShell active="/items" role={null}>
          <Link
            href="/items"
            className="mb-6 inline-flex min-h-11 items-center text-small underline underline-offset-4"
          >
            ← Materiały
          </Link>
          <Card>
            <LoadingState label="Wczytywanie materiału…" />
          </Card>
        </AppShell>
      }
    >
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
