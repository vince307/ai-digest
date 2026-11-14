// Copied from the Reading Desk kit (designs/src/components/reading-desk/primitives.tsx): `EmptyState`, `LoadingState`,
// `FilterSelect` and `SourceAvatar`. The kit's `SourceAvatar` is a client component only to swap a broken image for initials; the
// portal has no source images, so this copy shows initials and stays a server component (no `src` prop).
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

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="border-y py-8">
      <h3 className="font-display text-h2">{title}</h3>
      <p className="mt-2 max-w-[68ch] text-text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Wczytywanie materiałów…" }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" className="space-y-4 border-y py-6">
      <p className="text-small text-text-muted">{label}</p>
      <div aria-hidden="true" className="space-y-3">
        <div className="h-4 w-3/4 rounded-md bg-surface" />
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
