"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  initialFollowState,
  reduceFollow,
  shouldFollow,
  showJumpToLatest,
  type FollowEvent,
} from "@/lib/answer-follow";

const INTENT_KEYS = new Set(["PageUp", "ArrowUp", "Home"]);

/** Instant on purpose: an animated scroll would emit mid-flight `scroll` events the rule reads as "the user left". */
function scrollToBottom(): void {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
}

function inTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Keeps the bottom of the page in view while the live answer grows, as long as the reader has not scrolled up.
 * `text`/`phase` are the live copy's fields, `undefined` when there is no live copy. The final follow runs when the
 * live copy is cleared (the persisted list is then in the DOM), never keyed on the thread id.
 * DESIGN-GAP 2: „↓ do najnowszej” (the control that uses `showJump`) is the run's proposal, see chat-pane.tsx.
 */
export function useAnswerFollow({ text, phase }: { text: string | undefined; phase: string | undefined }) {
  const state = useRef(initialFollowState);
  const [showJump, setShowJump] = useState(false);

  const dispatch = useCallback((event: FollowEvent) => {
    state.current = reduceFollow(state.current, event);
    setShowJump(showJumpToLatest(state.current));
  }, []);

  useEffect(() => {
    const onScroll = () =>
      dispatch({
        type: "scroll",
        metrics: {
          scrollHeight: document.documentElement.scrollHeight,
          scrollY: window.scrollY,
          innerHeight: window.innerHeight,
        },
      });
    const onIntent = () => dispatch({ type: "intent" });
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) onIntent();
    };
    const onKey = (e: KeyboardEvent) => {
      if (INTENT_KEYS.has(e.key) && !inTextField(e.target)) onIntent();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchmove", onIntent, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchmove", onIntent);
      window.removeEventListener("keydown", onKey);
    };
  }, [dispatch]);

  // Each delta: the DOM has grown, the paint has not happened yet.
  useLayoutEffect(() => {
    if (text !== undefined && shouldFollow(state.current)) scrollToBottom();
  }, [text]);

  // The turn's end, then the live copy giving way to the persisted list: one last follow, then idle.
  const previous = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = phase;
    if (before === "streaming" && phase !== undefined && phase !== "streaming") dispatch({ type: "end" });
    if (before !== undefined && phase === undefined && state.current.phase !== "idle") {
      if (shouldFollow(state.current)) scrollToBottom();
      dispatch({ type: "settled" });
    }
  }, [phase, dispatch]);

  const pin = useCallback(() => {
    dispatch({ type: "start", scrollY: window.scrollY });
    scrollToBottom();
  }, [dispatch]);

  const jumpToLatest = useCallback(() => {
    dispatch({ type: "jump" });
    scrollToBottom();
    // The button disappears when pressed: focus moves to the stop control, else the question field.
    (document.getElementById("chat-stop") ?? document.getElementById("chat-question"))?.focus({ preventScroll: true });
  }, [dispatch]);

  return { showJump, jumpToLatest, pin };
}
