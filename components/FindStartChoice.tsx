"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ListChecks, Sparkles } from "lucide-react";
import { trackEvent } from "../lib/analytics";

/**
 * The first screen of Find my car (since Dec 2026): does the buyer already
 * have cars in mind, or start from zero? "Cars in mind" goes to the Compare
 * my cars flow (/decide), which ranks only their cars and then offers one car
 * from outside their list if it clearly suits them better. "From zero" is the
 * full questionnaire, as before.
 */
export default function FindStartChoice({ onFromZero }: { onFromZero: () => void }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16 pt-6 sm:px-6">
      <Link
        href="/"
        aria-label="Back to home"
        className="flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition hover:bg-charcoal-800/70"
      >
        <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
      </Link>

      <h1 className="mt-4 font-display text-2xl font-bold text-balance text-ink sm:text-3xl">
        Do you already have some cars in mind?
      </h1>
      <p className="mt-2 text-ink-soft">Either way works. Pick the one that sounds like you.</p>

      <div className="mt-8 grid gap-4">
        <Link
          href="/decide?from=find"
          onClick={() => trackEvent("find_start_cars_in_mind")}
          className="group flex items-start gap-4 rounded-[14px] border border-border bg-paper-raised p-5 shadow-sm transition hover:border-accent-rust/60"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-wash text-accent-rust">
            <ListChecks className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold text-ink">Yes, I have a few in mind</span>
            <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
              Add the cars you&rsquo;re considering, answer a few questions, and we rank just those for you. If a car you
              didn&rsquo;t list suits you clearly better, we&rsquo;ll mention it at the end.
            </span>
          </span>
          <ArrowRight className="mt-3 h-5 w-5 shrink-0 text-ink-faint transition group-hover:text-accent-rust" />
        </Link>

        <button
          type="button"
          onClick={() => {
            trackEvent("find_start_from_zero");
            onFromZero();
          }}
          className="group flex items-start gap-4 rounded-[14px] border border-border bg-paper-raised p-5 text-left shadow-sm transition hover:border-accent-rust/60"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-wash text-accent-rust">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold text-ink">No, start from zero</span>
            <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
              Tell us about your budget, family and driving, and we pick the 2 or 3 cars that suit you from every car on sale.
            </span>
          </span>
          <ArrowRight className="mt-3 h-5 w-5 shrink-0 text-ink-faint transition group-hover:text-accent-rust" />
        </button>
      </div>
    </div>
  );
}
