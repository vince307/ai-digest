export const FOLLOW_THRESHOLD_PX = 64;
export type ScrollMetrics = { scrollHeight: number; scrollY: number; innerHeight: number };
export type FollowPhase = "idle" | "streaming" | "ending";
export type FollowState = { phase: FollowPhase; pinned: boolean; lastY: number };
export type FollowEvent =
  | { type: "start"; scrollY: number }
  | { type: "scroll"; metrics: ScrollMetrics }
  | { type: "intent" }
  | { type: "jump" }
  | { type: "end" }
  | { type: "settled" };
export const initialFollowState: FollowState = { phase: "idle", pinned: true, lastY: 0 };
/** The one definition of "at the bottom" of the page. */
export function atBottom(m: ScrollMetrics, threshold = FOLLOW_THRESHOLD_PX): boolean {
  return m.scrollHeight - (m.scrollY + m.innerHeight) <= threshold;
}

export function reduceFollow(state: FollowState, event: FollowEvent): FollowState {
  switch (event.type) {
    case "start":
      return { phase: "streaming", pinned: true, lastY: event.scrollY };
    case "scroll": {
      if (state.phase === "idle") return state;
      const y = event.metrics.scrollY;
      // After the end frame the page refreshes and Next.js may scroll the new segment to the top in that commit; that
      // scroll is not the reader's, so while ending only an intent (wheel, touch, keys) can unpin.
      if (state.phase === "ending") return { ...state, lastY: y };
      // Any upward movement unpins, even within the threshold; only a still or downward position at the bottom pins.
      return { ...state, pinned: atBottom(event.metrics) && y >= state.lastY, lastY: y };
    }
    case "intent":
      return state.phase === "idle" ? state : { ...state, pinned: false };
    case "jump":
      return { ...state, pinned: true };
    case "end":
      return state.phase === "idle" ? state : { ...state, phase: "ending" };
    case "settled":
      return { ...state, phase: "idle" };
  }
}

export function shouldFollow(state: FollowState): boolean {
  return state.phase !== "idle" && state.pinned;
}

export function showJumpToLatest(state: FollowState): boolean {
  return state.phase === "streaming" && !state.pinned;
}
