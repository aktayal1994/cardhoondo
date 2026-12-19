"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { CheckCircle2, MinusCircle, Scale as ScaleIcon, IndianRupee, ArrowLeftRight, Undo2, Heart, Info } from "lucide-react";
import { ALL_FACETS } from "../lib/scoring/questionnaireWeights";
import type { RecommendOutput, RecommendCandidate, HiddenCar } from "../lib/scoring/recommend";
import type { WriteupOutput, WriteupCarOutput, WriteupFacetEntry } from "../lib/llm/writeup";
import type { ScoreBreakdownItem } from "../lib/scoring/types";
import { confidenceLabel, verdictPhrase } from "../lib/verdict";
import { formatOnRoad } from "../lib/format";
import { facetLabel as niceFacetLabel } from "../lib/cars/labels";
import FeedbackPrompt from "./FeedbackPrompt";
import JourneyNextSteps from "./JourneyNextSteps";
import ShareResultsButton from "./ShareResultsButton";

interface ResultsScreenProps {
  recommendOutput: RecommendOutput;
  recommendationResultId: string;
  writeup: WriteupOutput | null;
  writeupError: boolean;
  onSelectCar: (carId: string) => void;
  onCompare: () => void;
  onRestart: () => void;
  /** Optional block shown right under the intro line (save prompt / saved-search banner). */
  topSlot?: React.ReactNode;
  /** "Show next best": hide a car so the next best one takes its place, or bring it back. */
  onHideCar: (carId: string) => void;
  onUnhideCar: (carId: string) => void;
  /** Car whose hide/bring-back request is in flight (all such buttons are disabled meanwhile). */
  hidingCarId: string | null;
  hideError: boolean;
}

const TOTAL_FACETS = ALL_FACETS.length;

// How each review theme reads after "cars known for ...".
const LOVE_THEME_PHRASES: Record<string, string> = {
  ride_quality: "ride comfort",
  mileage_efficiency: "good mileage",
  reliability: "reliability",
  service_cost: "low service costs",
  after_sales_dealer: "a good service network",
  safety_build_quality: "safety and solid build",
  power_drivability: "strong engines",
  feature_tech: "features",
  cabin_space: "space",
  visibility_ergonomics: "being easy to drive",
};

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** "You like Toyota, so we leaned towards cars known for reliability and a good service network." */
function joinWithOr(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

function brandLoveSentence({ brands, themes }: { brands: string[]; themes: string[] }): string {
  const who = joinWithAnd(brands);
  const phrases = themes.map((t) => LOVE_THEME_PHRASES[t]).filter(Boolean);
  if (phrases.length === 0) {
    return `You like ${who}, so ${brands.length === 1 ? "its" : "their"} cars got a small nudge.`;
  }
  return `You like ${who}, so we leaned towards cars known for ${joinWithAnd(phrases)}, whatever the brand.`;
}

function carModelLabel(c: RecommendCandidate) {
  return `${c.brand} ${c.car_model}`;
}

/** Deterministic fallback reasons built straight from top_contributors --
 * used before the write-up arrives, and permanently if it fails (e.g. the
 * Gemini free-tier quota gate we hit on Aug 8). No LLM prose, just the same
 * underlying facts the write-up would have narrated. */
function fallbackEntries(breakdown: ScoreBreakdownItem[]): { positive: ScoreBreakdownItem[]; negative: ScoreBreakdownItem[] } {
  return {
    positive: breakdown.filter((b) => b.contribution > 0),
    negative: breakdown.filter((b) => b.contribution < 0),
  };
}

export default function ResultsScreen({
  recommendOutput,
  recommendationResultId,
  writeup,
  writeupError,
  onSelectCar,
  onCompare,
  onRestart,
  topSlot,
  onHideCar,
  onUnhideCar,
  hidingCarId,
  hideError,
}: ResultsScreenProps) {
  const { shortlist, cars_skipped_no_review_data } = recommendOutput;
  const hiddenCars = recommendOutput.hidden_cars ?? [];
  const hiddenStrip = (
    <HiddenCarsStrip cars={hiddenCars} onUnhide={onUnhideCar} busyCarId={hidingCarId} error={hideError} />
  );
  const writeupByCarId = new Map((writeup?.recommendations ?? []).map((w) => [w.car_id, w]));

  if (shortlist.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="text-lg font-medium text-ink">
          Nothing cleared the bar for a confident recommendation with these answers.
        </p>
        <p className="mt-2 text-ink-soft">
          {hiddenCars.length > 0
            ? "You have swapped out every car that fits your answers. Bring one back below, or try different answers."
            : "That's an honest result, not a bug: either nothing in the catalog matched your budget/fuel/seating, or the cars that did don't have enough review data yet."}
        </p>
        <div className="text-left">{hiddenStrip}</div>
        <button
          onClick={onRestart}
          className="mt-6 rounded-full border border-border px-6 py-3 text-sm font-medium text-ink-soft transition hover:border-accent-rust/50 hover:text-ink"
        >
          Try different answers
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">Your shortlist</h1>
            <button onClick={onRestart} className="mt-1 text-sm text-ink-faint underline decoration-dotted underline-offset-4 hover:text-ink-soft">
              Start over
            </button>
          </div>
          <ShareResultsButton
            recommendationResultId={recommendationResultId}
            shortlistKey={shortlist.map((c) => c.car_id).join(",")}
            ready={!!writeup || writeupError}
          />
        </div>
        <p className="mt-1 text-ink-soft">
          {shortlist.length === 1 ? "One car" : `${shortlist.length} cars`} matched your answers with enough evidence
          to rank confidently.
        </p>
      </motion.div>

      {/* Moved up from the very bottom of the page -- a prompt only the
          most engaged scrollers ever saw was structurally undercounting
          how the recommendation actually landed. Right after the intro
          line means every visitor sees it before deciding whether to read
          on, not just the ones who make it through all 3 cards. */}
      {recommendOutput.body_type_relaxed && (
        <p className="mt-6 flex items-start gap-2 rounded-[14px] border border-accent-rust/30 bg-accent-rust/5 p-4 text-sm text-ink">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-rust" strokeWidth={1.75} />
          <span>
            No {joinWithOr(recommendOutput.body_type_relaxed.wanted)} fits the rest of your answers, so these are
            the closest cars of any shape. Change your budget, fuel or seats to see one.
          </span>
        </p>
      )}

      {topSlot}

      <FeedbackPrompt recommendationResultId={recommendationResultId} />

      {hiddenStrip}

      {recommendOutput.brand_love && (
        <p className="mt-8 flex items-start gap-2 text-sm text-ink-soft">
          <Heart className="mt-0.5 h-4 w-4 shrink-0 text-accent-rust-soft" strokeWidth={1.75} />
          <span>{brandLoveSentence(recommendOutput.brand_love)}</span>
        </p>
      )}

      {/* Phones can't hover for the button's tooltip, so say what it does up front. */}
      {shortlist.length > 0 && hiddenCars.length === 0 && (
        <p className="mt-8 flex items-start gap-2 text-sm text-ink-soft">
          <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-accent-rust-soft" strokeWidth={1.75} />
          <span>
            Not keen on one of these? Tap <span className="font-medium text-ink">Show next best</span> on that car and
            we'll swap in the next best match for you. You can always bring it back.
          </span>
        </p>
      )}

      <div className="mt-6 space-y-6">
        {shortlist.map((candidate, idx) => (
          <ResultCard
            key={candidate.car_id}
            rank={idx + 1}
            candidate={candidate}
            writeupCar={writeupByCarId.get(candidate.car_id) ?? null}
            writeupPending={!writeup && !writeupError}
            writeupError={writeupError}
            onSelect={() => onSelectCar(candidate.car_id)}
            onHide={() => onHideCar(candidate.car_id)}
            hideBusy={hidingCarId !== null}
            hiding={hidingCarId === candidate.car_id}
          />
        ))}
      </div>

      {shortlist.length > 1 && (
        <button
          onClick={onCompare}
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-paper-raised py-3 text-sm font-medium text-ink transition hover:border-accent-rust/50"
        >
          <ScaleIcon className="h-4 w-4" strokeWidth={1.75} />
          Compare these cars side by side
        </button>
      )}

      {writeup?.closing_note && (
        <p className="mt-6 rounded-xl border border-border bg-charcoal-800/40 p-4 text-sm text-ink-soft">{writeup.closing_note}</p>
      )}

      {cars_skipped_no_review_data.length > 0 && (
        <p className="mt-6 text-sm text-ink-faint">
          {cars_skipped_no_review_data.length === 1 ? "One other car" : `${cars_skipped_no_review_data.length} other cars`} matched
          your budget and filters but don't have enough review data yet to rank confidently, so we left {cars_skipped_no_review_data.length === 1 ? "it" : "them"} out
          rather than guess.
        </p>
      )}

      <JourneyNextSteps current="exploring" />
    </main>
  );
}

function ResultCard({
  rank,
  candidate,
  writeupCar,
  writeupPending,
  writeupError,
  onSelect,
  onHide,
  hideBusy,
  hiding,
}: {
  rank: number;
  candidate: RecommendCandidate;
  writeupCar: WriteupCarOutput | null;
  writeupPending: boolean;
  writeupError: boolean;
  onSelect: () => void;
  onHide: () => void;
  hideBusy: boolean;
  hiding: boolean;
}) {
  const coveragePct = Math.round((candidate.facets_with_data / TOTAL_FACETS) * 100);
  const confidence = writeupCar?.confidence_label ?? confidenceLabel(candidate.coverage_ratio);
  const { positive, negative } = fallbackEntries(candidate.top_contributors);

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: (rank - 1) * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className={`rounded-[20px] border border-border bg-paper-raised p-5 shadow-card transition-opacity sm:p-6 ${hiding ? "opacity-50" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-rust font-mono text-xs font-medium text-charcoal-950 shadow-glow-sm">
            {rank}
          </span>
          <span className="rounded-full border border-border bg-charcoal-800/60 px-3 py-1 text-xs font-medium text-ink-soft">{confidence}</span>
        </div>
        <button
          onClick={onHide}
          disabled={hideBusy}
          title="Hide this car and show the next best match"
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink-soft transition hover:border-accent-rust/50 hover:text-ink disabled:cursor-wait disabled:opacity-60"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          {hiding ? "Swapping…" : "Show next best"}
        </button>
      </div>

      <h2 className="mt-3 font-display text-xl font-semibold text-ink">{carModelLabel(candidate)}</h2>
      <p className="text-sm text-ink-faint">
        {candidate.variant_id} · {formatOnRoad(candidate.price_on_road, candidate.price_city, candidate.price_basis)}
      </p>

      <div className="mt-4">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-charcoal-800">
          <motion.div
            className="h-full rounded-full bg-accent-rust"
            initial={{ width: 0 }}
            animate={{ width: `${coveragePct}%` }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
        <p className="mt-1.5 font-mono text-xs text-ink-faint">
          {candidate.facets_with_data} of {TOTAL_FACETS} review factors covered
        </p>
      </div>

      {writeupCar ? (
        <>
          <p className="mt-4 font-medium text-ink">{writeupCar.headline}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{writeupCar.narrative}</p>
        </>
      ) : writeupPending ? (
        <div className="mt-4 space-y-2" aria-hidden>
          <div className="h-3.5 w-4/5 animate-pulse rounded bg-charcoal-800" />
          <div className="h-3.5 w-full animate-pulse rounded bg-charcoal-800" />
          <div className="h-3.5 w-3/5 animate-pulse rounded bg-charcoal-800" />
        </div>
      ) : (
        <p className="mt-4 text-sm text-ink-soft">
          Here's what the review evidence itself shows for this car (the written summary isn't available right now):
        </p>
      )}

      <FacetList label="Reasons to like" tone="positive" entries={writeupCar?.reasons_to_like ?? positive} />
      <FacetList label="Watch-outs" tone="negative" entries={writeupCar?.watch_outs ?? negative} />

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          onClick={onSelect}
          className="text-sm font-medium text-accent-rust-soft underline decoration-dotted underline-offset-4 hover:text-accent-rust"
        >
          See full evidence for this car →
        </button>
        <Link
          href={`/quotation?car=${encodeURIComponent(candidate.car_id)}&variant=${encodeURIComponent(candidate.variant_id)}`}
          className="flex items-center gap-1 text-sm font-medium text-ink-soft underline decoration-dotted underline-offset-4 hover:text-ink"
        >
          <IndianRupee className="h-3.5 w-3.5" strokeWidth={1.75} /> Got a dealer quote? See where you can save
        </Link>
      </div>
    </motion.article>
  );
}

/** The cars hidden with "Show next best", each with a way to bring it back. */
function HiddenCarsStrip({
  cars,
  onUnhide,
  busyCarId,
  error,
}: {
  cars: HiddenCar[];
  onUnhide: (carId: string) => void;
  busyCarId: string | null;
  error: boolean;
}) {
  if (cars.length === 0 && !error) return null;
  return (
    <div className="mt-6 rounded-xl border border-border bg-charcoal-800/40 p-4 text-sm">
      {cars.length > 0 && (
        <>
          <p className="text-ink-soft">
            {cars.length === 1
              ? "You swapped out this car for the next best match."
              : `You swapped out these ${cars.length} cars for the next best matches.`}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {cars.map((c) => (
              <li key={c.car_id}>
                <button
                  onClick={() => onUnhide(c.car_id)}
                  disabled={busyCarId !== null}
                  className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent-rust/50 disabled:cursor-wait disabled:opacity-60"
                >
                  <span>
                    {c.brand} {c.car_model}
                  </span>
                  <span className="flex items-center gap-1 text-accent-rust-soft">
                    <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {busyCarId === c.car_id ? "Bringing back…" : "Bring back"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && (
        <p className={`text-negative ${cars.length > 0 ? "mt-2" : ""}`}>
          That didn't go through. Please try again in a moment.
        </p>
      )}
    </div>
  );
}

function FacetList({
  label,
  tone,
  entries,
}: {
  label: string;
  tone: "positive" | "negative";
  entries: (WriteupFacetEntry | ScoreBreakdownItem)[];
}) {
  if (entries.length === 0) return null;
  const Icon = tone === "positive" ? CheckCircle2 : MinusCircle;
  const colorClass = tone === "positive" ? "text-positive" : "text-negative";

  return (
    <div className="mt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">{label}</p>
      <ul className="mt-2 space-y-2">
        {entries.map((entry) => {
          const isWriteupEntry = "verdict" in entry;
          const facetLabel = niceFacetLabel(entry.facet);
          const verdict = isWriteupEntry ? entry.verdict : verdictPhrase(entry.score);
          // Older saved results can hold a weighted (fractional) count.
          const claimCount = Math.max(1, Math.round(entry.claim_count));
          return (
            <li key={entry.facet} className="flex gap-2 text-sm">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${colorClass}`} strokeWidth={1.75} />
              <span className="text-ink-soft">
                <span className="font-medium text-ink">{facetLabel}</span>: {verdict.toLowerCase()} ({claimCount}{" "}
                {claimCount === 1 ? "review" : "reviews"})
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
