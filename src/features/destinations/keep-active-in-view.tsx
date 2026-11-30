"use client";

import { useEffect, useRef } from "react";

/**
 * Scrolls a sideways tab row so its current tab is in view (phones, where the
 * row is wider than the screen). Place it inside the row's <nav>; the current
 * tab is the <li data-active>. Only the row scrolls, never the page.
 */
export function KeepActiveInView() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const nav = ref.current?.parentElement;
    const row = nav?.querySelector("ul");
    const active = row?.querySelector<HTMLElement>("li[data-active]");
    if (!row || !active) return;
    row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, []);
  return <span ref={ref} hidden />;
}
