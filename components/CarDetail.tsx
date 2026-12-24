"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import Link from "next/link";
import { ArrowLeft, IndianRupee } from "lucide-react";
import type { ScoreResult, ScoreBreakdownItem } from "../lib/scoring/types";
import { verdictPhrase, confidenceSentence } from "../lib/verdict";
import { formatOnRoad } from "../lib/format";
import { facetLabel, themeLabel } from "../lib/cars/labels";
import CarPicture from "./CarPicture";
import FeedbackPrompt from "./FeedbackPrompt";

interface CarDetailData {
  car_id: string;
  brand: string;
  car_model: string;
  variant_id: string;
  price_on_road: number | null;
  price_city?: string;
  price_basis?: "city" | "estimate" | "delhi";
  score: ScoreResult;
}

interface CarDetailProps {
  recommendationResultId: string;
  carId: string;
  fallbackLabel: string;
  onBack: () => void;
}

export default function CarDetail({ recommendationResultId, carId, fallbackLabel, onBack }: CarDetailProps) {
  const [data, setData] = useState<CarDetailData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(false);
    fetch("/api/car-detail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recommendation_result_id: recommendationResultId, car_id: carId }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("request failed");
        return res.json();
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [recommendationResultId, carId]);

  const byTheme = new Map<string, ScoreBreakdownItem[]>();
  for (const item of data?.score.breakdown ?? []) {
    const list = byTheme.get(item.theme) ?? [];
    list.push(item);
    byTheme.set(item.theme, list);
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
        Back to shortlist
      </button>

      <CarPicture carId={carId} name={fallbackLabel} sizes="(min-width: 640px) 260px, 70vw" priority className="mx-auto mt-4 w-full max-w-[17rem] sm:float-right sm:ml-6 sm:w-[260px]" />
      <h1 className="mt-4 font-display text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[44px]">{data ? `${data.brand} ${data.car_model}` : fallbackLabel}</h1>
      {data && (
        <p className="mt-2 text-ink-soft">
          {data.variant_id} · {formatOnRoad(data.price_on_road, data.price_city, data.price_basis)} ·{" "}
          <span className="font-mono">
            {data.score.facets_with_data} of {data.score.facets_with_data + data.score.facets_missing}
          </span>{" "}
          review factors covered
        </p>
      )}
      {data && (
        <Link
          href={`/quotation?car=${encodeURIComponent(data.car_id)}&variant=${encodeURIComponent(data.variant_id)}`}
          className="mt-2 flex w-fit items-center gap-1 text-sm font-medium text-accent-rust-soft underline decoration-dotted underline-offset-4 hover:text-accent-rust-soft"
        >
          <IndianRupee className="h-3.5 w-3.5" strokeWidth={1.75} /> Got a dealer quote? See where you can save
        </Link>
      )}

      {error && (
        <p className="mt-8 text-sm text-negative">
          Couldn't load the full evidence for this car right now. Try going back and reopening it.
        </p>
      )}

      {!data && !error && (
        <div className="mt-8 space-y-4" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-charcoal-800" />
          ))}
        </div>
      )}

      {data && (
        <div className="mt-8 space-y-8">
          {Array.from(byTheme.entries()).map(([theme, items], i) => (
            <motion.section
              key={theme}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: Math.min(i, 6) * 0.05, ease: [0.16, 1, 0.3, 1] }}
            >
              <h2 className="font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">{themeLabel(theme)}</h2>
              <div className="mt-3 space-y-4">
                {items.map((item) => (
                  <FacetDetail key={item.facet} item={item} />
                ))}
              </div>
            </motion.section>
          ))}
          {byTheme.size === 0 && (
            <p className="text-sm text-ink-soft">No review evidence available for this car yet.</p>
          )}

          {/* Second feedback touchpoint -- reaching this page at all is
              itself a trust signal (they clicked into the evidence), so
              asking here too catches sentiment the shortlist-level prompt
              alone would miss, e.g. someone who trusted the shortlist but
              found one car's specific evidence unconvincing. */}
          {byTheme.size > 0 && (
            <FeedbackPrompt recommendationResultId={recommendationResultId} carId={carId} variant="evidence" />
          )}
        </div>
      )}
    </main>
  );
}

function FacetDetail({ item }: { item: ScoreBreakdownItem }) {
  const thin = item.claim_count < 3;
  const verdict = thin ? "Early sign" : verdictPhrase(item.score);
  const tone = item.score >= 0.2 ? "bg-positive-bg text-positive" : item.score > -0.2 ? "bg-neutral-verdict-bg text-neutral-verdict" : "bg-negative-bg text-negative";

  return (
    <div className="rounded-2xl border border-border bg-paper p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-bold text-ink">{facetLabel(item.facet)}</p>
        <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{verdict}</span>
      </div>
      <p className="mt-1 text-sm text-ink-faint">{confidenceSentence(item.claim_count)}</p>

      {item.sample_evidence.length > 0 && (
        <ul className="mt-3 space-y-2">
          {item.sample_evidence.slice(0, 2).map((quote, i) => (
            <li key={i} className="flex gap-2.5 leading-relaxed text-ink-soft">
              <span
                className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                  quote.sentiment === "positive" ? "bg-positive" : quote.sentiment === "negative" ? "bg-negative" : "bg-neutral-verdict"
                }`}
              />
              <span>{quote.quote}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
