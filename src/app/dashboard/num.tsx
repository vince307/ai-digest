/** A number in the kit's mono face with tabular figures. */
export function Num({ children }: { children: number }) {
  return <span className="font-mono tabular-nums">{children}</span>;
}
