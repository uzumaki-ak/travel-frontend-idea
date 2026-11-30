"use client";

import { useEffect, useRef } from "react";

/**
 * Makes the phone's Back button close a popup / drawer instead of leaving the
 * page. While it is open, one history entry is added; Back pops it and closes.
 * Closing another way (X, outside tap, Esc) removes that entry again.
 */
export function useBackToClose(open: boolean, close: () => void) {
  const pushed = useRef(false);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) {
      // Closed by X / Esc / outside tap: drop the entry we added.
      if (pushed.current) {
        pushed.current = false;
        // Only if our entry is still the current one (not when the close came with a navigation).
        if ((history.state as { popup?: boolean } | null)?.popup) history.back();
      }
      return;
    }
    history.pushState({ ...(history.state ?? {}), popup: true }, "");
    pushed.current = true;
    const onPop = () => {
      if (!pushed.current) return;
      pushed.current = false;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);
}
