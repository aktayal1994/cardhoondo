"use client";

import Image from "next/image";
import Link from "next/link";

const STEP_LABELS = ["Core requirements", "Everyday driving", "What matters", "Your info"];

interface StepProgressProps {
  /** 1-indexed current step, 1-4. */
  current: number;
}

/** Where you are in the flow: four bars, one per step, filled as you go, with
 * the current step named in words. */
export default function StepProgress({ current }: StepProgressProps) {
  const total = STEP_LABELS.length;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
      <div className="flex items-center gap-4">
        <Link href="/" aria-label="CarDhoondo home" className="shrink-0">
          <Image src="/cardhoondo-icon.png" alt="" width={237} height={237} priority className="h-9 w-9" />
        </Link>
        <div className="flex-1">
          <div className="grid grid-cols-4 gap-1.5" aria-hidden>
            {STEP_LABELS.map((label, i) => (
              <span key={label} className={`h-1.5 rounded-full ${i + 1 < current ? "bg-denim/45" : i + 1 === current ? "bg-denim" : "bg-charcoal-700"}`} />
            ))}
          </div>
          <p className="mt-1.5 text-sm text-ink-soft">
            <span className="font-bold text-ink">{STEP_LABELS[current - 1]}</span>, step {current} of {total}
          </p>
        </div>
      </div>
    </div>
  );
}
