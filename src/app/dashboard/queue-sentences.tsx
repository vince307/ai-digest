import { Fragment, type ReactNode } from "react";
import type { EngineStatus } from "../../core/status/dashboard";
import { formatWarsaw } from "../../core/status/format";
import { Card } from "@/components/reading-desk/primitives";
import { VerdictBadge } from "@/components/ui/verdict-badge";
import { Num } from "./num";
import { invalidWords } from "./queue-copy";

/** Joins the terms with `separator`; the counts sentence uses the kit's muted „ / ”, the waiting sentence „ · ”. */
function join(parts: ReactNode[], separator: ReactNode = " · "): ReactNode {
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 && separator}
      {p}
    </Fragment>
  ));
}

const KIT_SEPARATOR = <span className="text-text-muted"> / </span>;

/**
 * What the next digest will hold and what still waits: the „Kolejka” card, two sentences.
 * DESIGN-GAP: the kit gives only an example counts line; the waiting sentence (zero terms omitted, all zero
 * „Nic nie czeka.”) is chosen here (change.md DESIGN-GAP 4).
 */
export function QueueSentences({ status }: { status: EngineStatus }) {
  const { counts, waiting, held } = status;
  const digest: ReactNode[] = [
    <span key="n">
      <Num>{counts.total}</Num> nowych
    </span>,
    <span key="w">
      <Num>{counts.watch}</Num> warto obejrzeć
    </span>,
    <span key="s">
      <Num>{counts.skim}</Num> przejrzeć
    </span>,
    <span key="k">
      <Num>{counts.skip}</Num> pomiń
    </span>,
  ];
  if (counts.withoutVerdict > 0)
    digest.push(
      <span key="v">
        <Num>{counts.withoutVerdict}</Num> bez werdyktu
      </span>,
    );

  const exhausted = waiting.exhausted + waiting.postsExhausted;
  const queue: ReactNode[] = [];
  if (waiting.videos > 0)
    queue.push(
      <span key="t">
        <Num>{waiting.videos}</Num> czeka na transkrypt
      </span>,
    );
  if (waiting.forSummary > 0)
    queue.push(
      <span key="f">
        <Num>{waiting.forSummary}</Num> czeka na streszczenie
      </span>,
    );
  if (waiting.posts > 0)
    queue.push(
      <span key="p">
        <Num>{waiting.posts}</Num> wpisów czeka
        {waiting.postsDeferred > 0 && (
          <>
            {" "}
            (<Num>{waiting.postsDeferred}</Num> odłożonych)
          </>
        )}
      </span>,
    );
  if (exhausted > 0)
    queue.push(
      <span key="e">
        <Num>{exhausted}</Num> z wyczerpanym limitem prób
      </span>,
    );
  const unreadable = invalidWords(counts.invalid);
  if (unreadable !== null)
    queue.push(
      <span key="i">
        <Num>{counts.invalid}</Num> {unreadable}
      </span>,
    );
  if (held.total > 0)
    queue.push(
      <span key="h">
        <Num>{held.total}</Num> wstrzymanych do digestu
        {held.oldest && ` (najstarsze od ${formatWarsaw(held.oldest)})`}
      </span>,
    );

  return (
    <Card title="Kolejka" id="queue">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {(["watch", "skim", "skip"] as const).map((v) => (
            <span key={v} className="inline-flex items-center gap-2">
              <VerdictBadge verdict={v} />
              <span className="text-small font-medium tabular-nums">{counts[v]}</span>
            </span>
          ))}
        </div>
        <p>{join(digest, KIT_SEPARATOR)}</p>
        <p className="text-text-muted">{queue.length === 0 ? "Nic nie czeka." : join(queue)}</p>
      </div>
    </Card>
  );
}
