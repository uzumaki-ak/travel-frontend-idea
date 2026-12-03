"use client";

/**
 * The destination's reviews in the dark band: the newest few, then "View more"
 * loads the next ones in place (no separate page). Phones: a swipe row at first,
 * a stacked list once more are loaded; tablet up: two columns.
 */
import { useState } from "react";
import type { Destination } from "@/content/destinations/schema";
import { formatMonthYear } from "@/features/experiences/format";
import { RatingStars } from "@/features/experiences/components/rating-stars";

type Review = Destination["reviews"][number];

const STEP = 4;

export function ReviewList({ reviews }: { reviews: Review[] }) {
  const [shown, setShown] = useState(STEP);
  // After "View more", phones show the reviews as a stacked list (as shops do), not a swipe row.
  const expanded = shown > STEP;
  const visible = reviews.slice(0, shown);
  const left = reviews.length - visible.length;

  return (
    <div className="flex min-w-0 flex-col gap-8 lg:col-span-8">
      <ul
        className={
          expanded
            ? "flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4"
            : "scrollbar-none relative -mx-(--gutter-x) flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-(--gutter-x) px-(--gutter-x) pb-1 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0"
        }
      >
        {visible.map((r) => (
          <li key={`${r.name}-${r.date}`} className={`flex shrink-0 snap-start flex-col gap-4 rounded-xl bg-white/[0.06] p-6 motion-safe:animate-[fade-in_0.4s_var(--ease-out-expo)] md:w-auto ${expanded ? "w-full" : "w-[85%]"}`}>
            <span className="flex items-center justify-between gap-3">
              <RatingStars value={r.rating} className="text-[0.95rem] [&>span:first-child]:text-fog/20 [&>span:last-child]:text-jade" />
              <span className="sr-only">{r.rating} out of 5</span>
              <span className="font-mono text-[0.72rem] text-fog/50">{formatMonthYear(r.date)}</span>
            </span>
            <p className="flex-1 leading-relaxed text-fog/90">“{r.text}”</p>
            <span className="flex flex-col gap-0.5 border-t border-white/10 pt-4">
              <span className="font-medium">
                {r.name} <span className="font-normal text-fog/50">· {r.from}</span>
              </span>
              <span className="truncate text-[0.82rem] text-jade">{r.tour}</span>
            </span>
          </li>
        ))}
      </ul>
      {left > 0 ? (
        <button
          type="button"
          onClick={() => setShown((n) => n + STEP)}
          className="cursor-pointer self-center rounded-full border border-fog/30 px-7 py-3 font-display font-semibold text-fog transition-colors hover:bg-jade hover:text-river-deep"
        >
          View more reviews ({left})
        </button>
      ) : null}
    </div>
  );
}
