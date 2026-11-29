"use client";

// FR-018 on the page: one message state per signed-in page (provider in `AppShell`), one toast, one hook every form
// calls. The rule itself is `src/lib/action-message.ts`; this file only carries it into React.
// DESIGN-GAP 2 (change.md): the kit's `#toast` has no accessible name and shows refusals too; the name „Wynik akcji", the
// placement and the absence of a close control are this run's proposal. DESIGN-GAP 3: refusals stay inline in their form.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  Suspense,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  expiryOf,
  initialMessageState,
  inlineFor,
  reduceMessage,
  toastCoversAnchor,
  toastText,
  type ActionMessage,
  type MessageState,
  type MessageTone,
} from "@/lib/action-message";

type Api = {
  start: (source: string) => number;
  settle: (token: number, source: string, result: SettleResult) => void;
};
export type SettleResult = { tone: MessageTone; text: string; code?: string };

const StateContext = createContext<MessageState | null>(null);
const ApiContext = createContext<Api | null>(null);

export function ActionMessageProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduceMessage, initialMessageState);
  const counter = useRef(0);
  // The control the owner last pressed or focused, and the one that started the current action (the toast's anchor).
  // Safari does not focus a clicked button, so a pointer press counts as well as a focus.
  const lastTouched = useRef<Element | null>(null);
  const anchor = useRef<Element | null>(null);
  useEffect(() => {
    const track = (e: Event) => {
      if (e.target instanceof Element) lastTouched.current = e.target;
    };
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("focusin", track, true);
    return () => {
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("focusin", track, true);
    };
  }, []);
  const api = useMemo<Api>(
    () => ({
      // The token comes from a ref counter: a reducer dispatch cannot return a value.
      start: (source) => {
        anchor.current = lastTouched.current ?? document.activeElement;
        const token = ++counter.current;
        dispatch({ type: "start", source, token });
        return token;
      },
      settle: (token, source, r) => dispatch({ type: "settle", token, source, ...r }),
    }),
    [],
  );
  const reset = useCallback(() => dispatch({ type: "reset" }), []);
  const current = state.current;
  const id = current?.id;
  const ms = current ? expiryOf(current) : null;
  useEffect(() => {
    if (id === undefined || ms === null) return;
    // Expiry carries the id: an old timer never clears a newer message.
    const t = setTimeout(() => dispatch({ type: "expire", id }), ms);
    return () => clearTimeout(t);
  }, [id, ms]);
  return (
    <ApiContext.Provider value={api}>
      <StateContext.Provider value={state}>{children}</StateContext.Provider>
      <Suspense fallback={null}>
        <ResetOnNavigation onReset={reset} />
      </Suspense>
      <ActionToast text={toastText(state)} anchor={anchor} />
    </ApiContext.Provider>
  );
}

// A message never follows the owner to another page. `usePathname` is runtime data, so under Cache Components it sits in
// its own Suspense boundary and the rest of the shell still prerenders.
function ResetOnNavigation({ onReset }: { onReset: () => void }) {
  const pathname = usePathname();
  const first = useRef(pathname);
  useEffect(() => {
    if (first.current !== pathname) {
      first.current = pathname;
      onReset();
    }
  }, [pathname, onReset]);
  return null;
}

// Always mounted and emptied, never hidden (a hidden live region leaves the accessibility tree and the next text is not
// announced). A sibling after `<main>`, so `main` keeps its own status regions; it holds no control, so it never
// intercepts a click on a button under it. Row 4.7: when the bottom placement would cover the control that started the
// action (a submit button at the viewport bottom, mostly below 800 px), the toast sits at the top instead (`data-top`).
function ActionToast({ text, anchor }: { text: string; anchor: { current: Element | null } }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const w = wrapper.current;
    if (!w) return;
    const el = anchor.current;
    const p = box.current;
    const top =
      text !== "" &&
      p !== null &&
      el !== null &&
      el.isConnected &&
      el !== document.body &&
      // The inset of the bottom placement: `bottom-4`, `nav:bottom-6`.
      toastCoversAnchor(
        p.getBoundingClientRect(),
        el.getBoundingClientRect(),
        window.innerHeight,
        window.matchMedia("(min-width: 50rem)").matches ? 24 : 16,
      );
    w.toggleAttribute("data-top", top);
  }, [text, anchor]);
  return (
    <div
      ref={wrapper}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label="Wynik akcji"
      className="pointer-events-none fixed right-4 bottom-4 left-4 z-50 flex justify-end data-top:top-4 data-top:bottom-auto nav:right-6 nav:bottom-6 nav:left-auto nav:data-top:top-6 nav:data-top:bottom-auto"
    >
      {text !== "" && (
        <p
          ref={box}
          className="w-full rounded-md border border-border-strong bg-surface-raised px-4 py-3 text-small text-foreground shadow-toast nav:max-w-dialog"
        >
          {text}
        </p>
      )}
    </div>
  );
}

export type ActionMessageHandle = {
  /** Call in the submit event (`onSubmit` / `onClick`), before the action runs: clears the old message at once. */
  start: () => void;
  /** Call on the action path after the await; `null` for a result with nothing to say. A superseded result is dropped. */
  settle: (result: SettleResult | null) => void;
  /** The non-ok message of this source, or null (outside a provider: the own last result, whatever its tone). */
  inline: ActionMessage | null;
  /** The element focused at `start`, for `useRestoreFocus`. */
  focusRef: { current: Element | null };
};

export function useActionMessage(source: string): ActionMessageHandle {
  const state = useContext(StateContext);
  const api = useContext(ApiContext);
  const token = useRef(0);
  const focusRef = useRef<Element | null>(null);
  const [local, setLocal] = useState<ActionMessage | null>(null);
  const start = useCallback(() => {
    focusRef.current = typeof document === "undefined" ? null : document.activeElement;
    if (api) token.current = api.start(source);
    else setLocal(null);
  }, [api, source]);
  const settle = useCallback(
    (result: SettleResult | null) => {
      if (result === null) return;
      if (api) api.settle(token.current, source, result);
      else setLocal({ id: 0, source, ...result });
    },
    [api, source],
  );
  const inline = api && state ? inlineFor(state, source) : local;
  return { start, settle, inline, focusRef };
}

/**
 * Follow-up `2026-11-23-portal-client-errors` #11: a submit button that was `disabled` while pending drops the focus to
 * `<body>`; once the result has committed (`pending` is `false` again) it gets the focus back, only when nothing else
 * has taken it. An effect, never inside `settle`, where the button is still disabled.
 */
export function useRestoreFocus(handle: Pick<ActionMessageHandle, "focusRef">, pending: boolean): void {
  const was = useRef(pending);
  useEffect(() => {
    if (was.current && !pending) {
      const el = handle.focusRef.current;
      if (
        el instanceof HTMLElement &&
        el.isConnected &&
        document.activeElement === document.body &&
        !(el as HTMLButtonElement).disabled
      ) {
        el.focus();
      }
    }
    was.current = pending;
  }, [pending, handle.focusRef]);
}
