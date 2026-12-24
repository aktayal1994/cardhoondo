"use client";

import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, MinusCircle, Scale as ScaleIcon, IndianRupee, ArrowLeftRight, Undo2, Heart, Info } from "lucide-react";
import { ALL_FACETS } from "../lib/scoring/questionnaireWeights";
import type { RecommendOutput, RecommendCandidate, HiddenCar } from "../lib/scoring/recommend";
import type { WriteupOutput, WriteupCarOutput, WriteupFacetEntry } from "../lib/llm/writeup";
import type { ScoreBreakdownItem } from "../lib/scoring/types";
import { confidenceLabel, verdictPhrase } from "../lib/verdict";
import { formatOnRoad } from "../lib/format";
import { facetLabel as niceFacetLabel } from "../lib/cars/labels";
import { carCutout } from "../lib/cars/carPictures";
import CarPicture, { PictureNote } from "./CarPicture";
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
/** Below this many reviews a topic is shown as an early sign, not a verdict. */
const THIN_BELOW = 3;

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
          className="mt-6 rounded-xl border border-border px-6 py-3 text-sm font-medium text-ink-soft transition hover:border-accent-rust/50 hover:text-ink"
        >
          Try different answers
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl">Your shortlist</h1>
          <p className="mt-3 max-w-[52ch] text-lg text-ink-soft">
            {shortlist.length === 1 ? "One car" : `${shortlist.length} cars`} matched your answers with enough evidence to rank
            confidently.
          </p>
        </div>
        <ShareResultsButton
          recommendationResultId={recommendationResultId}
          shortlistKey={shortlist.map((c) => c.car_id).join(",")}
          ready={!!writeup || writeupError}
        />
      </div>

      {recommendOutput.body_type_relaxed && (
        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-wash p-4 text-[15px] text-ink">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-accent-rust-soft" strokeWidth={1.75} />
          <span>
            No {joinWithOr(recommendOutput.body_type_relaxed.wanted)} fits the rest of your answers, so these are
            the closest cars of any shape. Change your budget, fuel or seats to see one.
          </span>
        </p>
      )}

      {shortlist.length > 1 && <AtAGlance cars={shortlist} writeups={writeupByCarId} onCompare={onCompare} />}

      {topSlot}

      {hiddenStrip}

      {recommendOutput.brand_love && (
        <p className="mt-6 flex items-start gap-2 text-[15px] text-ink-soft">
          <Heart className="mt-0.5 h-4 w-4 shrink-0 text-accent-rust-soft" strokeWidth={1.75} />
          <span>{brandLoveSentence(recommendOutput.brand_love)}</span>
        </p>
      )}

      <div className="mt-8 space-y-6">
        {shortlist.map((candidate, idx) => (
          <Fragment key={candidate.car_id}>
            <ResultCard
              rank={idx + 1}
              candidate={candidate}
              writeupCar={writeupByCarId.get(candidate.car_id) ?? null}
              writeupPending={!writeup && !writeupError}
              onSelect={() => onSelectCar(candidate.car_id)}
              onHide={() => onHideCar(candidate.car_id)}
              hideBusy={hidingCarId !== null}
              hiding={hidingCarId === candidate.car_id}
            />
            {/* Asked right after the top match: early enough that most visitors
                still see it, but only once there is something to react to. */}
            {idx === 0 && (
              <>
                {hiddenCars.length === 0 && (
                  <p className="text-[15px] leading-relaxed text-ink-soft">
                    Not keen on one of these? Tap <span className="font-semibold text-ink">Show next best</span> on that car
                    and we&apos;ll swap in the next best match for you. You can always bring it back.
                  </p>
                )}
                <FeedbackPrompt recommendationResultId={recommendationResultId} />
              </>
            )}
          </Fragment>
        ))}
      </div>

      {writeup?.closing_note && (
        <p className="mt-8 rounded-2xl bg-wash p-5 leading-relaxed text-ink">{writeup.closing_note}</p>
      )}

      {cars_skipped_no_review_data.length > 0 && (
        <p className="mt-6 text-sm leading-relaxed text-ink-faint">
          {cars_skipped_no_review_data.length === 1 ? "One other car" : `${cars_skipped_no_review_data.length} other cars`} matched
          your budget and filters but don&apos;t have enough review data yet to rank confidently, so we left{" "}
          {cars_skipped_no_review_data.length === 1 ? "it" : "them"} out rather than guess.
        </p>
      )}

      <PictureNote className="mt-6" />

      <JourneyNextSteps current="exploring" />

      <button onClick={onRestart} className="mt-8 text-[15px] font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">
        Start over with new answers
      </button>
    </main>
  );
}

type AnyEntry = WriteupFacetEntry | ScoreBreakdownItem;

const countOf = (e: AnyEntry) => Math.max(1, Math.round(e.claim_count));

/** The best-evidenced entry: one with 3+ reviews if there is any, else the first. */
function leadEntry(entries: AnyEntry[]): AnyEntry | undefined {
  return entries.find((e) => countOf(e) >= THIN_BELOW) ?? entries[0];
}

function entriesFor(c: RecommendCandidate, w: WriteupCarOutput | null | undefined) {
  const { positive, negative } = fallbackEntries(c.top_contributors);
  return { likes: (w?.reasons_to_like ?? positive) as AnyEntry[], watch: (w?.watch_outs ?? negative) as AnyEntry[] };
}

/** The whole answer on one screen: price, best point and main watch-out per car. */
function AtAGlance({
  cars,
  writeups,
  onCompare,
}: {
  cars: RecommendCandidate[];
  writeups: Map<string, WriteupCarOutput>;
  onCompare: () => void;
}) {
  return (
    <section aria-label="Your cars at a glance" className="mt-8 rounded-2xl bg-wash p-2">
      <div className={`grid gap-2 ${cars.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {cars.map((c, i) => {
          const { likes, watch } = entriesFor(c, writeups.get(c.car_id));
          const best = leadEntry(likes);
          const worst = leadEntry(watch);
          return (
            <a key={c.car_id} href={`#car-${c.car_id}`} className="block rounded-xl bg-paper p-4 transition hover:shadow-card">
              <span className="flex items-center justify-between gap-3 sm:flex-col-reverse sm:items-stretch">
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2">
                    <span className="text-lg font-extrabold text-accent-rust-soft">{i + 1}</span>
                    <span className="text-lg font-bold leading-snug tracking-[-0.015em] text-ink">{carModelLabel(c)}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-soft">{formatOnRoad(c.price_on_road, c.price_city, c.price_basis)}</span>
                </span>
                <CarPicture carId={c.car_id} name="" priority sizes="(min-width: 640px) 220px, 120px" className="w-[120px] shrink-0 sm:mx-auto sm:w-full sm:max-w-[220px]" />
              </span>
              {best && (
                <span className="mt-3 flex gap-2 text-sm text-ink">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-positive" strokeWidth={2} aria-label="Best point" />
                  {niceFacetLabel(best.facet)}
                </span>
              )}
              {worst && (
                <span className="mt-1.5 flex gap-2 text-sm text-ink">
                  <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-negative" strokeWidth={2} aria-label="Watch out for" />
                  {niceFacetLabel(worst.facet)}
                </span>
              )}
            </a>
          );
        })}
      </div>
      <button
        onClick={onCompare}
        className="flex w-full items-center justify-center gap-2 px-3 pb-2 pt-4 text-[15px] font-bold text-ink underline-offset-4 hover:underline"
      >
        <ScaleIcon className="h-4 w-4" strokeWidth={2} />
        Compare these cars side by side
      </button>
    </section>
  );
}

function ResultCard({
  rank,
  candidate,
  writeupCar,
  writeupPending,
  onSelect,
  onHide,
  hideBusy,
  hiding,
}: {
  rank: number;
  candidate: RecommendCandidate;
  writeupCar: WriteupCarOutput | null;
  writeupPending: boolean;
  onSelect: () => void;
  onHide: () => void;
  hideBusy: boolean;
  hiding: boolean;
}) {
  const confidence = writeupCar?.confidence_label ?? confidenceLabel(candidate.coverage_ratio);
  const { likes, watch } = entriesFor(candidate, writeupCar);
  const top = rank === 1;
  const picture = carCutout(candidate.car_id);

  return (
    <article
      id={`car-${candidate.car_id}`}
      className={`scroll-mt-24 overflow-hidden rounded-2xl bg-paper transition-opacity ${
        top ? "shadow-card ring-2 ring-denim" : "border border-border"
      } ${hiding ? "opacity-50" : ""}`}
    >
      <div className={top ? "bg-stage px-5 py-6 sm:px-8 sm:py-8" : "px-5 pt-6 sm:px-8 sm:pt-8"}>
        <div className={picture ? "grid items-center gap-5 sm:grid-cols-[1.2fr_0.8fr]" : undefined}>
          <div>
            <p className={`text-[15px] font-bold ${top ? "text-accent-rust" : "text-accent-rust-soft"}`}>
              {top ? "Your best match" : `Number ${rank} for you`}
            </p>
            <h2 className={`mt-1 font-display font-extrabold leading-[1.08] tracking-[-0.03em] text-ink ${top ? "text-[32px] sm:text-[44px]" : "text-[26px] sm:text-[32px]"}`}>
              {carModelLabel(candidate)}
            </h2>
            <p className="mt-2 text-ink-soft">
              {candidate.variant_id}, <span className="font-semibold text-ink">{formatOnRoad(candidate.price_on_road, candidate.price_city, candidate.price_basis)}</span>
            </p>
          </div>
          {picture && (
            <Image src={picture.src} width={picture.width} height={picture.height} alt={`${carModelLabel(candidate)} (illustration)`} sizes="(min-width: 640px) 320px, 90vw" className="h-auto w-full" />
          )}
        </div>
      </div>

      <div className="px-5 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-6">
        {writeupCar ? (
          <>
            <p className="max-w-[60ch] text-xl font-bold leading-snug tracking-[-0.015em] text-ink">{writeupCar.headline}</p>
            <p className="mt-3 max-w-[68ch] leading-relaxed text-ink-soft">{writeupCar.narrative}</p>
          </>
        ) : writeupPending ? (
          <div className="space-y-2.5" aria-hidden>
            <div className="h-5 w-4/5 animate-pulse rounded bg-charcoal-800" />
            <div className="h-4 w-full animate-pulse rounded bg-charcoal-800" />
            <div className="h-4 w-3/5 animate-pulse rounded bg-charcoal-800" />
          </div>
        ) : (
          <p className="text-ink-soft">
            Here&apos;s what the review evidence itself shows for this car (the written summary isn&apos;t available right now):
          </p>
        )}

        <div className={`mt-6 grid gap-4 ${likes.length > 0 && watch.length > 0 ? "md:grid-cols-2" : ""}`}>
          <FacetList label="Reasons to like" tone="positive" entries={likes} />
          <FacetList label="Watch-outs" tone="negative" entries={watch} />
        </div>

        <p className="mt-5 text-sm text-ink-faint">
          {confidence}. Reviews cover {candidate.facets_with_data} of the {TOTAL_FACETS} things we check.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button onClick={onSelect} className={`rd-btn ${top ? "" : "rd-btn-line"}`}>
            See the full evidence
          </button>
          <button
            onClick={onHide}
            disabled={hideBusy}
            title="Hide this car and show the next best match"
            className="flex h-12 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-ink-soft transition hover:bg-wash hover:text-ink disabled:cursor-wait disabled:opacity-60"
          >
            <ArrowLeftRight className="h-4 w-4" strokeWidth={2} />
            {hiding ? "Swapping…" : "Show next best"}
          </button>
          <Link
            href={`/quotation?car=${encodeURIComponent(candidate.car_id)}&variant=${encodeURIComponent(candidate.variant_id)}`}
            className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-ink-soft transition hover:bg-wash hover:text-ink"
          >
            <IndianRupee className="h-4 w-4 shrink-0" strokeWidth={2} /> Got a dealer quote? Check it
          </Link>
        </div>
      </div>
    </article>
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

function FacetList({ label, tone, entries }: { label: string; tone: "positive" | "negative"; entries: AnyEntry[] }) {
  if (entries.length === 0) return null;
  const good = tone === "positive";
  const Icon = good ? CheckCircle2 : MinusCircle;
  return (
    <div className={`rounded-2xl p-4 sm:p-5 ${good ? "bg-positive-bg" : "bg-negative-bg"}`}>
      <h3 className={`text-[15px] font-bold ${good ? "text-positive" : "text-negative"}`}>{label}</h3>
      <ul className="mt-3 space-y-3">
        {entries.map((entry) => {
          const verdict = "verdict" in entry ? entry.verdict : verdictPhrase(entry.score);
          // Older saved results can hold a weighted (fractional) count.
          const n = countOf(entry);
          return (
            <li key={entry.facet} className="flex gap-2.5">
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${good ? "text-positive" : "text-negative"}`} strokeWidth={1.75} />
              <span>
                <span className="block font-semibold leading-snug text-ink">{niceFacetLabel(entry.facet)}</span>
                {/* One or two reviews are not a verdict: say so instead of "strongly". */}
                <span className="block text-sm text-ink-soft">
                  {n < THIN_BELOW ? `Early sign, only ${n} ${n === 1 ? "review" : "reviews"}` : `${verdict}, ${n} reviews`}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
