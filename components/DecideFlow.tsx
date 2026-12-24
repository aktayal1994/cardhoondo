"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, Plus, Quote, Search, X } from "lucide-react";
import QuestionCard from "./QuestionCard";
import { QUESTIONS, type QuestionDef } from "../lib/questions";
import type { QuestionnaireAnswers } from "../lib/scoring/questionnaireWeights";
import { useCatalogLoad } from "../lib/useCatalogOptions";
import CarPicture, { PictureNote } from "./CarPicture";
import { carDisplayName } from "../lib/cars/featured";
import { fuelLabel } from "../lib/cars/format";
import { formatOnRoad } from "../lib/format";
import { trackEvent } from "../lib/analytics";
import IntroStep, { type IntroValues } from "./IntroStep";
import { loadQuestionnaireState, saveIntro } from "../lib/questionnaireStore";
import { readUtm } from "../lib/utm";
import { useMe } from "../lib/auth/useMe";
import { BUDGET_SLIDER_MIN, BUDGET_SLIDER_TOP } from "../lib/scoring/recommend";
import FeedbackPrompt from "./FeedbackPrompt";
import { DECIDE_QUESTION_IDS, type DecideArea, type DecideCar, type DecideResult, type DecideSuggestion } from "../lib/decide/types";

/** One is enough: a single car still gets its fit and, if one suits the
 * buyer clearly better, a suggestion from outside their list. */
const MIN_CARS = 1;
/** From this many cars on, a gentle pointer to Find my car (never a block). */
const MANY_CARS = 7;

interface PickableCar {
  car_id: string;
  brand: string;
  model: string;
  name: string;
  fuels: string[];
  minPrice: number | null;
  maxPrice: number | null;
}

/** Popular cross-shops offered as one-tap starts (only those we can rank). */
const QUICK_PAIRS: [string, string][] = [
  ["maruti_baleno", "maruti_swift"],
  ["hyundai_creta", "kia_seltos"],
  ["tata_nexon", "maruti_brezza"],
  ["tata_punch", "hyundai_exter"],
  ["honda_city", "hyundai_verna"],
  ["hyundai_venue", "kia_sonet"],
];

function lakh(n: number | null): string {
  if (n == null) return "";
  return `from ₹${(n / 100000).toFixed(1)} lakh`;
}

export default function DecideFlow() {
  const router = useRouter();
  const params = useSearchParams();
  const { rows, failed: catalogFailed, retry: retryCatalog } = useCatalogLoad();

  const cars: PickableCar[] = useMemo(() => {
    const byId = new Map<string, PickableCar>();
    for (const r of rows ?? []) {
      const c = byId.get(r.car_id) ?? {
        car_id: r.car_id,
        brand: r.brand,
        model: r.model,
        name: carDisplayName(r.brand, r.model),
        fuels: [],
        minPrice: null,
        maxPrice: null,
      };
      const f = r.fuel ? fuelLabel(r.fuel) : "";
      if (f && !c.fuels.includes(f)) c.fuels.push(f);
      if (r.price != null && (c.minPrice == null || r.price < c.minPrice)) c.minPrice = r.price;
      if (r.price != null && (c.maxPrice == null || r.price > c.maxPrice)) c.maxPrice = r.price;
      byId.set(r.car_id, c);
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);
  const carById = useMemo(() => new Map(cars.map((c) => [c.car_id, c])), [cars]);

  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [answers, setAnswers] = useState<QuestionnaireAnswers>({});
  const [stage, setStage] = useState<"pick" | "ask" | "result">("pick");
  const [result, setResult] = useState<DecideResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  // The "I have cars in mind" path of Find my car (/decide?from=find) asks
  // name, pincode and phone before the result, like the questionnaire does.
  // Standalone Compare my cars stays anonymous.
  const [fromFind] = useState(() => params.get("from") === "find");
  // Where an anonymous run started ("Is the X right for me?" buttons pass
  // ?via=<page kind>); kept from first load, since the URL is rewritten.
  const [entry] = useState(() => params.get("via") ?? "direct");
  const [contact, setContact] = useState<IntroValues | null>(null);
  const [stageBeforeContact, setStageBeforeContact] = useState(false);
  const [initialContact, setInitialContact] = useState<IntroValues | undefined>(undefined);
  const [savedContact, setSavedContact] = useState<IntroValues | undefined>(undefined);
  const me = useMe();

  // Details already typed in this tab (e.g. a from-zero search) prefill the
  // form; signed-in people see the details from their last saved search.
  useEffect(() => {
    if (!fromFind) return;
    const intro = loadQuestionnaireState().intro;
    if (intro?.consent_notice_version) setInitialContact(intro);
  }, [fromFind]);
  useEffect(() => {
    if (!fromFind || me.status !== "authed") return;
    let cancelled = false;
    fetch("/api/me/contact", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.contact) setSavedContact(json.contact);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fromFind, me.status]);

  // ?cars=a,b from a comparison or car page starts with them picked.
  useEffect(() => {
    if (!rows) return;
    const fromUrl = (params.get("cars") ?? "")
      .split(",")
      .filter((id) => carById.has(id));
    if (fromUrl.length > 0) setPicked(Array.from(new Set(fromUrl)));
    if (fromUrl.length >= MIN_CARS) setStage("ask");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  function scrollTop() {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function clearBudget() {
    setAnswers(({ q_budget_range: _old, ...rest }) => rest);
  }

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    clearBudget();
    setQuery("");
  }

  // The fuel question only offers fuels at least one picked car is sold in.
  const questions: QuestionDef[] = useMemo(() => {
    const fuels = new Set(picked.flatMap((id) => carById.get(id)?.fuels ?? []));
    return DECIDE_QUESTION_IDS.map((id) => QUESTIONS.find((q) => q.id === id)!)
      .filter(Boolean)
      .map((q) => {
        if (q.id === "q_budget_range") {
          return {
            ...q,
            explainer: "It starts wide enough for every car you picked. Narrow it and we'll pick the version of each car that fits, and set aside any car that has none.",
          };
        }
        if (q.id !== "q_fuel") return q;
        const options = q.options.filter(
          (o) => o.value === "No preference" || fuels.has(o.value) || (o.value === "Petrol" && fuels.has("Hybrid")),
        );
        return { ...q, options, prompt: "Which fuel would you go for?" };
      })
      .filter((q) => !(q.id === "q_fuel" && q.options.length <= 2));
  }, [picked, carById]);

  // The budget starts wide enough to hold every version of every picked car,
  // so leaving it untouched changes nothing.
  const budgetSeed: string[] | undefined = useMemo(() => {
    const prices = picked.flatMap((id) => [carById.get(id)?.minPrice, carById.get(id)?.maxPrice]).filter((p): p is number => p != null);
    if (prices.length === 0) return undefined;
    const lo = Math.max(BUDGET_SLIDER_MIN, Math.floor((Math.min(...prices) / 100000) * 2) / 2);
    const hi = Math.min(BUDGET_SLIDER_TOP, Math.ceil(Math.max(...prices) / 100000));
    return [String(lo), String(Math.max(hi, lo + 1))];
  }, [picked, carById]);

  // A new set of cars gets a fresh starting budget.
  useEffect(() => {
    if (stage !== "ask" || !budgetSeed) return;
    setAnswers((a) => (a.q_budget_range ? a : { ...a, q_budget_range: budgetSeed }));
  }, [stage, budgetSeed]);

  const visible = questions.filter((q) => !q.shouldShow || q.shouldShow(answers));
  const missing = visible.filter((q) => {
    if (!q.required) return false;
    const v = answers[q.id];
    return v == null || (Array.isArray(v) && v.length === 0);
  });

  function setAnswer(id: string, v: string | string[]) {
    setAnswers((a) => {
      const next = { ...a, [id]: v };
      // Drop answers to questions that are now hidden (e.g. gearbox for EV-only).
      for (const q of questions) if (q.shouldShow && !q.shouldShow(next)) delete next[q.id];
      return next;
    });
  }

  async function run(ids: string[] = picked, who: IntroValues | null = contact) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          car_ids: ids,
          answers,
          ...(who
            ? {
                name: who.name,
                pincode: who.pincode,
                phone_number: who.phone_number,
                consent_notice_version: who.consent_notice_version,
              }
            : { entry }),
          utm: readUtm(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Something went wrong.");
      setResult(json as DecideResult);
      setStage("result");
      router.replace(`/decide?cars=${ids.join(",")}${fromFind ? "&from=find" : ""}`, { scroll: false });
      trackEvent("decide_run", { cars: ids.length });
      const s = (json as DecideResult).suggestion;
      if (s) trackEvent("decide_suggestion_shown", { car_id: s.car_id, kind: s.kind });
      scrollTop();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (!rows && catalogFailed) {
    return (
      <div className="mt-8" role="alert">
        <p className="text-sm text-ink">We couldn&rsquo;t load the list of cars. Please check your connection.</p>
        <button
          type="button"
          onClick={retryCatalog}
          className="mt-3 rounded-lg bg-accent-rust px-5 py-2.5 text-sm font-semibold text-stage transition hover:brightness-105"
        >
          Try again
        </button>
      </div>
    );
  }
  if (!rows) {
    return <p className="mt-8 text-sm text-ink-soft">Loading cars…</p>;
  }

  return (
    <div ref={topRef} className="scroll-mt-24">
      <PickedBar picked={picked} carById={carById} onRemove={stage === "pick" ? toggle : undefined} />

      {stage === "pick" && (
        <section className="mt-6">
          <h2 className="font-display text-xl font-bold text-ink">Which cars are you considering?</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Add one or more. We&rsquo;ll rank only these, for how you drive, and tell you if a car you didn&rsquo;t list suits you
            clearly better.
          </p>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={picked.length === 0 ? "Type a car, e.g. Baleno" : "Add another car"}
              className="w-full rounded-xl border border-border bg-paper-raised py-3 pl-9 pr-3 text-sm text-ink placeholder:text-ink-faint focus:border-accent-rust/70 focus:outline-none disabled:opacity-60"
              aria-label="Search cars"
            />
          </div>

          {query.trim().length > 0 && (
            <ul className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-border bg-paper-raised">
              {cars
                .filter((c) => `${c.name} ${c.model}`.toLowerCase().includes(query.trim().toLowerCase()))
                .slice(0, 12)
                .map((c) => (
                  <li key={c.car_id}>
                    <button
                      type="button"
                      onClick={() => toggle(c.car_id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-wash"
                    >
                      <CarPicture carId={c.car_id} name="" sizes="72px" className="w-[72px] shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold text-ink">{c.name}</span>
                        <span className="block text-xs text-ink-faint">
                          {c.fuels.join(", ")} {c.minPrice ? `· ${lakh(c.minPrice)}` : ""}
                        </span>
                      </span>
                      {picked.includes(c.car_id) ? (
                        <Check className="h-4 w-4 text-accent-rust-soft" />
                      ) : (
                        <Plus className="h-4 w-4 text-ink-faint" />
                      )}
                    </button>
                  </li>
                ))}
            </ul>
          )}

          {picked.length === 0 && (
            <div className="mt-6">
              <p className="text-sm font-semibold text-ink-soft">Or start with a common one</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_PAIRS.filter(([a, b]) => carById.has(a) && carById.has(b)).map(([a, b]) => (
                  <button
                    key={`${a}-${b}`}
                    type="button"
                    onClick={() => {
                      setPicked([a, b]);
                      clearBudget();
                    }}
                    className="rounded-full border border-border bg-paper-raised px-4 py-2 text-sm font-medium text-ink transition hover:border-accent-rust/50"
                  >
                    {carById.get(a)!.model} vs {carById.get(b)!.model}
                  </button>
                ))}
              </div>
            </div>
          )}

          {picked.length >= MANY_CARS && (
            <p className="mt-6 rounded-2xl bg-wash px-4 py-3 text-sm text-ink">
              That&rsquo;s a long list.{" "}
              <Link href="/questionnaire/core-requirements?start=zero" className="font-semibold text-accent-rust-soft underline underline-offset-2">
                Find my car
              </Link>{" "}
              can narrow it down for you, or carry on here.
            </p>
          )}

          <button
            type="button"
            disabled={picked.length < MIN_CARS}
            onClick={() => {
              setStage("ask");
              trackEvent("decide_cars_picked", { count: picked.length });
              scrollTop();
            }}
            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent-rust px-5 py-3 text-sm font-semibold text-stage transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            {picked.length < MIN_CARS ? `Pick ${MIN_CARS - picked.length} more` : "Next: how you drive"} <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      )}

      {stage === "ask" && stageBeforeContact && (
        <section className="mt-2">
          <button type="button" onClick={() => setStageBeforeContact(false)} className="mt-4 text-sm font-medium text-accent-rust-soft underline underline-offset-2">
            Back to the questions
          </button>
          {loading ? (
            <p className="mt-8 text-sm text-ink-soft">Weighing them up…</p>
          ) : (
            <IntroStep
              initialValues={initialContact}
              savedContact={savedContact}
              eventPrefix="decide_intro"
              onContinue={(values) => {
                saveIntro(values);
                setContact(values);
                trackEvent("decide_intro_submitted");
                void run(picked, values).then(() => setStageBeforeContact(false));
              }}
            />
          )}
          {error && <p className="mt-4 text-sm font-medium text-red-700">{error}</p>}
        </section>
      )}

      {stage === "ask" && !stageBeforeContact && (
        <section className="mt-6">
          <button type="button" onClick={() => setStage("pick")} className="text-sm font-medium text-accent-rust-soft underline underline-offset-2">
            Change cars
          </button>
          <div className="mt-6 space-y-10">
            {visible.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                value={answers[q.id] ?? (q.id === "q_budget_range" ? budgetSeed : undefined)}
                answers={answers}
                onChange={(v) => setAnswer(q.id, v)}
                limitToCars={q.id === "q_budget_range" ? picked : undefined}
                compact
              />
            ))}
          </div>
          {error && <p className="mt-6 text-sm font-medium text-red-700">{error}</p>}
          <button
            type="button"
            disabled={missing.length > 0 || loading}
            onClick={() => {
              if (fromFind && !contact) {
                setStageBeforeContact(true);
                trackEvent("decide_intro_shown");
                scrollTop();
                return;
              }
              void run();
            }}
            className="mt-10 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent-rust px-5 py-3 text-sm font-semibold text-stage transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
          >
            {loading
              ? "Weighing them up…"
              : missing.length > 0
                ? `${missing.length} more to answer`
                : fromFind && !contact
                  ? "Next: a few details"
                  : "Which one suits me?"}
            {!loading && missing.length === 0 && <ArrowRight className="h-4 w-4" />}
          </button>
        </section>
      )}

      {stage === "result" && result && (
        <ResultView
          result={result}
          onEdit={() => {
            setStage("ask");
            scrollTop();
          }}
          onAddSuggestion={(id) => {
            trackEvent("decide_suggestion_added", { car_id: id });
            const ids = picked.includes(id) ? picked : [...picked, id];
            setPicked(ids);
            void run(ids);
          }}
          adding={loading}
          onRestart={() => {
            setPicked([]);
            setAnswers({});
            setResult(null);
            setStage("pick");
            router.replace("/decide", { scroll: false });
          }}
        />
      )}
    </div>
  );
}

function PickedBar({
  picked,
  carById,
  onRemove,
}: {
  picked: string[];
  carById: Map<string, PickableCar>;
  onRemove?: (id: string) => void;
}) {
  if (picked.length === 0) return null;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      {picked.map((id, i) => (
        <span key={id} className="flex items-center gap-2">
          {i > 0 && <span className="text-xs font-semibold text-ink-faint">vs</span>}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-denim px-3.5 py-1.5 text-sm font-semibold text-white">
            {carById.get(id)?.model ?? id}
            {onRemove && (
              <button type="button" onClick={() => onRemove(id)} aria-label={`Remove ${carById.get(id)?.model ?? id}`} className="-mr-1 rounded-full p-0.5 hover:bg-white/20">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        </span>
      ))}
    </div>
  );
}

type Strength = "clear" | "close" | "tie";

const STRENGTH_HEADLINE: Record<Strength, (w: string, r: string) => string> = {
  clear: (w, r) => `The ${w} suits you better than the ${r}.`,
  close: (w, r) => `The ${w} edges it, but the ${r} is close.`,
  tie: (w, r) => `For you, the ${w} and ${r} are too close to call.`,
};

const STRENGTH_LINE: Record<Strength, string> = {
  clear: "For the way you drive and what you care about, the reviews clearly lean one way.",
  close: "It comes down to a few areas. If the ones below matter most to you, go with the leader. If not, let the test drive and the price decide.",
  tie: "Reviews rate them about the same for what you need. Let the test drive, the variant you can afford and the dealer's price decide.",
};

/** One line per car in the ranked list, measured against #1. */
const RANK_LINE: Record<Strength, (w: string) => string> = {
  clear: (w) => `Clearly behind the ${w} for you`,
  close: (w) => `Close behind the ${w}`,
  tie: (w) => `Level with the ${w} for you`,
};

function ResultView({
  result,
  onEdit,
  onRestart,
  onAddSuggestion,
  adding,
}: {
  result: DecideResult;
  onEdit: () => void;
  onRestart: () => void;
  onAddSuggestion: (carId: string) => void;
  adding: boolean;
}) {
  const { cars, not_fit, verdict } = result;
  const pickedCount = cars.length + not_fit.length;
  const byId = new Map(cars.map((c) => [c.car_id, c]));
  const winner = cars[0];
  const [otherId, setOtherId] = useState<string | undefined>(verdict?.runner_up_id);
  const other = otherId ? byId.get(otherId) : undefined;
  const matchup = verdict && otherId ? verdict.matchups[otherId] : undefined;
  const matchupRef = useRef<HTMLDivElement>(null);

  function showMatchup(id: string) {
    setOtherId(id);
    requestAnimationFrame(() => matchupRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const runnerUp = verdict ? byId.get(verdict.runner_up_id) : undefined;
  const headlineMatchup = verdict ? verdict.matchups[verdict.runner_up_id] : undefined;

  return (
    <section className="mt-6">
      {runnerUp && headlineMatchup ? (
        <div className="rounded-2xl bg-stage px-5 py-7 text-white sm:px-8 sm:py-9">
          <p className="text-[15px] font-bold text-accent-rust">Our verdict for you</p>
          <h2 className="mt-2 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance sm:text-[40px]">
            {STRENGTH_HEADLINE[headlineMatchup.strength](winner.model, runnerUp.model)}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-white/85">{STRENGTH_LINE[headlineMatchup.strength]}</p>
          <CarPicture carId={winner.car_id} name={winner.name} sizes="(min-width: 640px) 320px, 80vw" className="mx-auto mt-6 w-full max-w-[20rem]" />
        </div>
      ) : winner ? (
        <div className="rounded-2xl bg-stage px-5 py-7 text-white sm:px-8 sm:py-9">
          <p className="text-[15px] font-bold text-accent-rust">Our verdict for you</p>
          <h2 className="mt-2 font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-balance sm:text-[40px]">
            {pickedCount === 1 ? `Here's how the ${winner.model} fits you.` : `Only the ${winner.model} fits what you need.`}
          </h2>
          <CarPicture carId={winner.car_id} name={winner.name} sizes="(min-width: 640px) 320px, 80vw" className="mx-auto mt-6 w-full max-w-[20rem]" />
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-paper-raised px-5 py-6">
          <h2 className="font-display text-xl font-bold text-ink">
            {pickedCount === 1 ? "That car doesn't fit what you told us." : "None of these fit what you told us."}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">See why below, or let Find my car suggest cars that do.</p>
        </div>
      )}

      {verdict && cars.length >= 3 && (
        <ol className="mt-6 divide-y divide-border rounded-2xl border border-border bg-paper-raised">
          {cars.map((c) => {
            const m = verdict.matchups[c.car_id];
            return (
              <li key={c.car_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="font-display font-bold text-ink">
                    #{c.rank} {c.model}
                  </span>
                  <span className="block text-sm text-ink-soft">{m ? RANK_LINE[m.strength](winner.model) : "Best fit for what you told us"}</span>
                </span>
                {m && (
                  <button
                    type="button"
                    onClick={() => showMatchup(c.car_id)}
                    aria-pressed={otherId === c.car_id}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      otherId === c.car_id ? "border-accent-rust bg-accent-rust text-stage" : "border-border text-accent-rust-soft hover:border-accent-rust/50"
                    }`}
                  >
                    {otherId === c.car_id ? "Shown below" : `vs ${winner.model}`}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {not_fit.length > 0 && (
        <div className="mt-4 rounded-2xl border border-border bg-paper-raised p-4">
          {not_fit.map((n) => (
            <div key={n.car_id} className="mt-3 first:mt-0">
              <p className="text-sm font-semibold text-ink">Why the {n.model} is out</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                {n.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {matchup && other && (
        <div ref={matchupRef} className="scroll-mt-24">
          {cars.length >= 3 && (
            <p className="mt-8 text-sm font-semibold text-ink-soft">
              {winner.model} vs {other.model}
            </p>
          )}
          {matchup.ahead.length > 0 && (
            <AreaList title={`Where the ${winner.model} is ahead`} areas={matchup.ahead} lead={winner.model} other={other.model} leadIsWinner />
          )}
          {matchup.behind.length > 0 && (
            <AreaList title={`Where the ${other.model} is ahead`} areas={matchup.behind} lead={other.model} other={winner.model} leadIsWinner={false} />
          )}
          {matchup.ahead.length === 0 && matchup.behind.length === 0 && (
            <p className="mt-6 text-ink-soft">
              No single area separates the {winner.model} and {other.model} clearly in the reviews. The difference comes from many
              small ones and from the size and fuel checks below.
            </p>
          )}
        </div>
      )}

      <div className={`mt-8 grid gap-4 ${cars.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2"}`}>
        {cars.map((c) => (
          <CarCard key={c.car_id} car={c} slug={result.car_pages[c.car_id]} />
        ))}
      </div>

      {result.suggestion && (
        <SuggestionCard suggestion={result.suggestion} onAdd={onAddSuggestion} adding={adding} />
      )}

      {result.run_id && <FeedbackPrompt key={result.run_id} decideRunId={result.run_id} variant="decide" />}

      {result.compare_links.length > 0 && (
        <p className="mt-6 text-sm text-ink-soft">
          Want the full head-to-head?{" "}
          {result.compare_links.map((l, i) => (
            <span key={l.slug}>
              {i > 0 && " · "}
              <Link href={`/compare/${l.slug}`} className="font-medium text-accent-rust-soft underline underline-offset-2">
                {l.a} vs {l.b}
              </Link>
            </span>
          ))}
        </p>
      )}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button type="button" onClick={onEdit} className="rounded-xl border-2 border-border bg-paper px-5 py-3 text-sm font-semibold text-ink transition hover:border-accent-rust/50">
          Change my answers
        </button>
        <button type="button" onClick={onRestart} className="rounded-xl border-2 border-border bg-paper px-5 py-3 text-sm font-semibold text-ink transition hover:border-accent-rust/50">
          Compare other cars
        </button>
        <Link
          href="/questionnaire/core-requirements?start=zero"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent-rust px-5 py-3 text-sm font-semibold text-stage transition hover:brightness-105"
        >
          Not sure about any of them? Find my car <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <PictureNote className="mt-6" />
      <p className="mt-2 text-xs leading-relaxed text-ink-faint">
        Ranked with the same scoring as Find my car, using only owner and expert reviews. Prices are {result.price_city ?? "New Delhi"} on-road. No dealer or maker pays to change this.
      </p>
    </section>
  );
}

function AreaList({
  title,
  areas,
  lead,
  other,
  leadIsWinner,
}: {
  title: string;
  areas: DecideArea[];
  lead: string;
  other: string;
  leadIsWinner: boolean;
}) {
  return (
    <div className="mt-8">
      <h3 className="font-display text-lg font-bold text-ink">{title}</h3>
      <ul className="mt-3 space-y-3">
        {areas.map((a) => {
          const leadVerdict = leadIsWinner ? a.winner_verdict : a.other_verdict;
          const otherVerdict = leadIsWinner ? a.other_verdict : a.winner_verdict;
          return (
            <li key={a.facet} className="rounded-2xl border border-border bg-paper-raised p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{a.label}</span>
                {a.matters_to_you && (
                  <span className="rounded bg-wash px-2 py-0.5 text-xs font-semibold text-accent-rust-soft">Matters to you</span>
                )}
              </div>
              <p className="mt-1 text-sm text-ink-soft">
                {lead}: <span className="font-medium text-ink">{leadVerdict}</span> · {other}: {otherVerdict}
              </p>
              {a.quote && (
                <p className="mt-2 flex gap-2 text-sm italic text-ink-soft">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" />
                  <span>{a.quote}</span>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CarCard({ car, slug }: { car: DecideCar; slug?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-paper-raised p-4 shadow-sm">
      <CarPicture carId={car.car_id} name="" sizes="(min-width: 640px) 240px, 70vw" className="mx-auto mb-3 w-full max-w-[15rem]" />
      <p className="text-sm font-semibold text-ink-soft">#{car.rank} for you</p>
      <h3 className="mt-1 font-display text-lg font-bold text-ink">{car.name}</h3>
      <p className="mt-0.5 text-xs text-ink-faint">
        Best version for you: {car.variant_id} · {car.fuel}
        {car.transmission ? ` ${car.transmission.toLowerCase()}` : ""}
      </p>
      <p className="mt-1 text-sm font-medium text-ink">{formatOnRoad(car.price_on_road, car.price_city, car.price_basis)}</p>

      {car.strengths.length > 0 && (
        <>
          <p className="mt-3 text-sm font-semibold text-ink-soft">Reviews praise</p>
          <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
            {car.strengths.map((s) => (
              <li key={s.facet}>
                {s.label}: <span className="text-ink">{s.verdict}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {car.weaknesses.length > 0 && (
        <>
          <p className="mt-3 text-sm font-semibold text-ink-soft">Reviews complain about</p>
          <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
            {car.weaknesses.map((s) => (
              <li key={s.facet}>
                {s.label}: <span className="text-ink">{s.verdict}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {car.adjustments.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-border pt-3 text-xs leading-relaxed text-ink-soft">
          {car.adjustments.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      {slug && (
        <Link href={`/cars/${slug}`} className="mt-3 inline-block text-sm font-medium text-accent-rust-soft underline underline-offset-2">
          Full {car.model} review
        </Link>
      )}
    </div>
  );
}

/** "One more worth a look": a car the buyer didn't list that clearly suits
 * their answers better than their best pick (or fits when none of theirs do).
 * Shown after their own results, never in place of them. */
function SuggestionCard({
  suggestion: s,
  onAdd,
  adding,
}: {
  suggestion: DecideSuggestion;
  onAdd: (carId: string) => void;
  adding: boolean;
}) {
  const lines = s.ahead.length > 0 ? s.ahead : null;
  return (
    <div className="mt-8 rounded-2xl border-2 border-accent-rust/40 bg-wash p-5 sm:p-6">
      <CarPicture carId={s.car_id} name={s.name} sizes="(min-width: 640px) 220px, 70vw" className="mx-auto mb-3 w-full max-w-[15rem] sm:float-right sm:ml-5 sm:w-[220px]" />
      <p className="text-xs font-semibold text-accent-rust-soft">One more worth a look, if you&rsquo;re open to it</p>
      <h3 className="mt-1 font-display text-xl font-bold text-ink">{s.name}</h3>
      <p className="mt-0.5 text-xs text-ink-faint">
        Best version for you: {s.variant_id} · {s.fuel}
        {s.transmission ? ` ${s.transmission.toLowerCase()}` : ""} · {formatOnRoad(s.price_on_road, s.price_city, s.price_basis)}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-ink">
        {s.kind === "better" && s.beats_model
          ? `It wasn't on your list, but for the way you drive and what you care about, reviews rate it clearly ahead of the ${s.beats_model}.`
          : "It wasn't on your list, but it fits everything you told us."}
      </p>
      {lines ? (
        <ul className="mt-3 space-y-1.5 text-sm text-ink-soft">
          {lines.map((a) => (
            <li key={a.facet}>
              <span className="font-medium text-ink">{a.label}</span> · {s.model}: <span className="text-ink">{a.winner_verdict}</span> ·{" "}
              {s.beats_model}: {a.other_verdict}
              {a.matters_to_you && <span className="ml-1.5 whitespace-nowrap rounded bg-paper-raised px-1.5 py-0.5 text-xs font-semibold text-accent-rust-soft">Matters to you</span>}
            </li>
          ))}
        </ul>
      ) : (
        s.strengths.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-ink-soft">
            {s.strengths.map((x) => (
              <li key={x.facet}>
                <span className="font-medium text-ink">{x.label}:</span> {x.verdict}
              </li>
            ))}
          </ul>
        )
      )}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="button"
          disabled={adding}
          onClick={() => onAdd(s.car_id)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent-rust px-5 py-3 text-sm font-semibold text-stage transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
        >
          {adding ? "Adding it…" : `Add the ${s.model} to my comparison`} {!adding && <Plus className="h-4 w-4" />}
        </button>
        {s.slug && (
          <Link
            href={`/cars/${s.slug}`}
            onClick={() => trackEvent("decide_suggestion_review_opened", { car_id: s.car_id })}
            className="text-sm font-medium text-accent-rust-soft underline underline-offset-2"
          >
            Read the full {s.model} review
          </Link>
        )}
      </div>
    </div>
  );
}
