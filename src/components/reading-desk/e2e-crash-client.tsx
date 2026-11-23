"use client";

import { useEffect, useState } from "react";

/** Throws during render after mount: a client error with no server digest (E2E probe only). */
export function ClientCrash() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(t);
  }, []);
  if (mounted) throw new Error("e2e client crash");
  return null;
}
