// `EmptyState`, `LoadingState`, `FilterSelect` and `SourceAvatar` started as copies of the Reading Desk kit;
// `Card` and `StatTile` come from the owner's 2026-11-14 board
// (portal-theme-refresh). The kit's `SourceAvatar` is a client component only to swap a broken image for initials; the
// portal has no source images, so this copy shows initials and stays a server component (no `src` prop).
// `EmptyState` and `LoadingState` draw no rule of their own: a `Card` frames them (no double rules where blocks meet).
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SourceAvatar({ name, size = "default" }: { name: string; size?: "default" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex ${size === "lg" ? "size-8" : "size-6"} shrink-0 items-center justify-center overflow-hidden rounded-sm border bg-surface text-small text-text-muted`}
    >
      {name
        .replace(/^[@\W]+/, "")
        .slice(0, 2)
        .toUpperCase() || "?"}
    </span>
  );
}

/**
 * A framed section on the Signal surface (no shadow: the package keeps shadows for the dialog). With `title` it carries
 * an `h2` as the header row with a bottom border; with `title` and `id` the section is named by that heading
 * (`<id>-heading`) unless the caller passes its own `aria-label`.
 */
export function Card({
  title,
  id,
  kicker,
  aside,
  focusableHeading = false,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title?: string;
  id?: string;
  /** Small mono line before the title, outside the heading and hidden from assistive technology. */
  kicker?: ReactNode;
  /** Muted note on the right of the header row. */
  aside?: ReactNode;
  /** The heading can take programmatic focus (`tabIndex={-1}`), e.g. after the row that held the focus was removed. */
  focusableHeading?: boolean;
}) {
  const headingId = title && id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId && props["aria-label"] === undefined ? headingId : undefined}
      className={cn("rounded-md border bg-surface p-5", className)}
      {...props}
    >
      {title && !kicker && !aside && !focusableHeading && (
        <h2 id={headingId} className="-mx-5 -mt-5 mb-4 border-b px-5 py-3.5 font-display text-h2 font-semibold">
          {title}
        </h2>
      )}
      {title && (kicker || aside || focusableHeading) && (
        <div className="-mx-5 -mt-5 mb-4 flex items-start justify-between gap-3 border-b px-5 py-3.5">
          <div className="min-w-0">
            {kicker && (
              <p aria-hidden="true" className="mb-1 font-mono text-small tracking-wide text-accent uppercase">
                {kicker}
              </p>
            )}
            <h2
              id={headingId}
              tabIndex={focusableHeading ? -1 : undefined}
              className="font-display text-h2 font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
            >
              {title}
            </h2>
          </div>
          {aside && <div className="shrink-0 pt-1 text-small text-text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * One figure of the overview: a muted label, the value in the display face, an optional detail line (icon allowed).
 * `muted` shows the value as a placeholder (the figure cannot be read now).
 */
export function StatTile({
  label,
  value,
  detail,
  muted = false,
  variant = "framed",
}: {
  label: string;
  value: string | number;
  detail?: ReactNode;
  muted?: boolean;
  /** `cell` drops the tile's own frame, for a cell of a bordered strip. */
  variant?: "framed" | "cell";
}) {
  return (
    <div
      className={cn("flex flex-col gap-2 p-5", variant === "framed" ? "rounded-md border bg-surface" : "bg-surface")}
    >
      <p className="text-small text-text-muted">{label}</p>
      <p
        className={cn("font-display text-display font-semibold wrap-anywhere tabular-nums", muted && "text-text-muted")}
      >
        {value}
      </p>
      {detail && <div className="flex items-center gap-2 text-small text-text-muted">{detail}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  headingLevel = 3,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  /** The heading element of the title; 3 keeps today's markup. */
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <div>
      <Heading className="font-display text-h2">{title}</Heading>
      <p className="mt-2 max-w-reading text-text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Wczytywanie materiałów…" }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <p className="text-small text-text-muted">{label}</p>
      <div aria-hidden="true" className="space-y-3">
        <div className="h-4 w-3/4 rounded-md bg-surface-raised" />
        <div className="h-4 w-1/2 rounded-md bg-surface-raised" />
      </div>
    </div>
  );
}

export function FilterSelect({
  label,
  id,
  children,
  className,
  ...props
}: ComponentProps<"select"> & { label: string; id: string }) {
  return (
    <label htmlFor={id} className="block text-small">
      <span className="mb-2 block text-text-muted">{label}</span>
      <select
        id={id}
        className={cn(
          "h-11 w-full max-w-full rounded-sm border border-input bg-background px-3 text-small text-foreground disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}
