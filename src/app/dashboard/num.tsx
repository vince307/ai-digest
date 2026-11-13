/** A count as the kit's Dashboard sketch writes it: bold, in the body face, with tabular figures. */
export function Num({ children }: { children: number }) {
  return <strong className="tabular-nums">{children}</strong>;
}
