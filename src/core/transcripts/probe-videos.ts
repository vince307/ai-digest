import type { ProbeVideo } from "./types";

/**
 * The fixed list the server probe runs (no caller-chosen ids). Public videos with captions in their
 * original language, verified live (oEmbed + captions) on 2026-11-08; `lang` is that original language.
 */
export const PROBE_VIDEOS: readonly ProbeVideo[] = [
  { id: "eifcDbiHfFw", lang: "pl" },
  { id: "Vce4cD_5XW0", lang: "pl" },
  { id: "TFCDWrEBaFM", lang: "en" },
  { id: "jNQXAC9IVRw", lang: "en" },
];
