// DESIGN-GAP 3 (demo-account): the kit's `.demo-strip` (status dot, mono uppercase label, the description on the right and
// hidden below 800 px) with the portal's copy. Each guarded page component renders it when its guard's role is `demo`;
// `AppShell` never does (it renders before the guard on four pages, plan-review F1).
import { DemoSample } from "./demo-sample";

export const DEMO_STRIP_LABEL = "DEMO · TYLKO PODGLĄD";
export const DEMO_STRIP_DESCRIPTION =
  "Prawdziwe dane portalu bez adresów, kwot i treści promptów. Zmiany są wyłączone.";

export function DemoStrip() {
  return (
    <div
      data-demo-strip
      className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2 border-b pb-4 font-mono text-small tracking-wide text-text-muted"
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
      <span className="uppercase">{DEMO_STRIP_LABEL}</span>
      <span className="ml-auto tracking-normal max-nav:hidden">{DEMO_STRIP_DESCRIPTION}</span>
      <DemoSample />
    </div>
  );
}
