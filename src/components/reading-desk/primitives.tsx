// `EmptyState`, `LoadingState`, `FilterSelect` and `SourceAvatar` started as copies of the Reading Desk kit
// (designs/src/components/reading-desk/primitives.tsx); `Card` and `StatTile` come from the owner's 2026-11-14 board
// (portal-theme-refresh). The kit's `SourceAvatar` is a client component only to swap a broken image for initials; the
// portal has no source images, so this copy shows initials and stays a server component (no `src` prop).
// `EmptyState` and `LoadingState` draw no rule of their own: a `Card` frames them (no double rules where blocks meet).
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SourceAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-surface text-small text-text-muted"
    >
      {name
        .replace(/^[@\W]+/, "")
        .slice(0, 2)
        .toUpperCase() || "?"}
    </span>
  );
}

/**
 * A framed section. With `title` it carries an `h2`; with `title` and `id` the section is named by that heading
 * (`<id>-heading`) unless the caller passes its own `aria-label`.
 */
export function Card({
  title,
  id,
  children,
  className,
  ...props
}: Omit<ComponentProps<"section">, "title"> & { title?: string; id?: string }) {
  const headingId = title && id ? `${id}-heading` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId && props["aria-label"] === undefined ? headingId : undefined}
      className={cn("rounded-2xl border bg-surface p-5 shadow-card", className)}
      {...props}
    >
      {title && (
        <h2 id={headingId} className="mb-4 font-display text-h2 font-semibold">
          {title}
        </h2>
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
}: {
  label: string;
  value: string | number;
  detail?: ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border bg-surface p-5 shadow-card">
      <p className="text-small text-text-muted">{label}</p>
      <p
        className={cn(
          "font-display text-display font-semibold [overflow-wrap:anywhere] tabular-nums",
          muted && "text-text-muted",
        )}
      >
        {value}
      </p>
      {detail && <div className="flex items-center gap-2 text-small text-text-muted">{detail}</div>}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div>
      <h3 className="font-display text-h2">{title}</h3>
      <p className="mt-2 max-w-[68ch] text-text-muted">{description}</p>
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
          "h-11 max-w-full rounded-md border border-input bg-background px-3 text-small text-foreground disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}
