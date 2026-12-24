"use client";

import { readUtm } from "../lib/utm";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ThinkingBridge from "./ThinkingBridge";
import ResultsScreen from "./ResultsScreen";
import CarDetail from "./CarDetail";
import CompareView from "./CompareView";
import SaveSearchPrompt from "./SaveSearchPrompt";
import SavedSearchBanner from "./SavedSearchBanner";
import AuthSheet from "./AuthSheet";
import SiteHeader from "./SiteHeader";
import { loadQuestionnaireState, clearQuestionnaireState, saveAnswers, saveResult, loadResult } from "../lib/questionnaireStore";
import { isSectionComplete } from "../lib/questions";
import { HIDDEN_CARS_KEY, type RecommendOutput } from "../lib/scoring/recommend";
import type { WriteupOutput } from "../lib/llm/writeup";
import { trackEvent } from "../lib/analytics";
import { loadPendingClaim, savePendingClaim, type PendingClaim } from "../lib/auth/pendingClaim";
import type { Persona } from "../lib/persona/derivePersona";
import type { SavedSearchItem, ShortlistDiff } from "../lib/saved/items";

type Step = "loading" | "thinking" | "results" | "detail" | "compare" | "error" | "signin" | "gone";

type RecommendResponse = RecommendOutput & {
  questionnaire_response_id: string;
  recommendation_result_id: string;
  claim_token?: string;
  persona?: Persona;
  writeup?: WriteupOutput | null;
  diff?: ShortlistDiff;
  saved_search?: SavedSearchItem | null;
};

export type ResultsSource = { kind: "fresh" } | { kind: "saved"; id: string };

/**
 * The whole results experience (thinking -> results -> evidence detail ->
 * compare) as one in-page state machine, for two sources:
 *  - "fresh": the answers just given in the questionnaire (sessionStorage),
 *    submitted to /api/recommend;
 *  - "saved": a saved search reopened from an account; the server re-runs the
 *    recommender on the stored answers and reports what changed.
 */
function ResultsFlowInner({ source, onBusyChange }: { source: ResultsSource; onBusyChange?: (busy: boolean) => void }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("loading");
  const submitted = useRef(false);
  const responseId = useRef<string | null>(null);

  const [recommendOutput, setRecommendOutput] = useState<RecommendOutput | null>(null);
  const [recommendationResultId, setRecommendationResultId] = useState<string | null>(null);
  const [recommendReady, setRecommendReady] = useState(false);

  const [writeup, setWriteup] = useState<WriteupOutput | null>(null);
  const [writeupError, setWriteupError] = useState(false);

  const [selectedCarId, setSelectedCarId] = useState<string | null>(null);

  // "Not for me": the car being hidden/brought back right now, and whether the last try failed.
  const [hidingCarId, setHidingCarId] = useState<string | null>(null);
  const [hideError, setHideError] = useState(false);
  // Only the newest write-up request may land (hiding cars quickly fires several).
  const writeupSeq = useRef(0);

  const [claim, setClaim] = useState<PendingClaim | null>(null);
  const [savedInfo, setSavedInfo] = useState<{ saved: SavedSearchItem | null; diff: ShortlistDiff | null } | null>(null);

  const fetchWriteup = useCallback((resultId: string) => {
    const seq = ++writeupSeq.current;
    fetch("/api/writeup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recommendation_result_id: resultId }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("writeup failed");
        return res.json();
      })
      .then((json: WriteupOutput) => {
        if (seq === writeupSeq.current) setWriteup(json);
      })
      .catch(() => {
        if (seq === writeupSeq.current) setWriteupError(true);
      });
  }, []);

  const submitFresh = useCallback(async () => {
    const stored = loadQuestionnaireState();
    // Contact details + consent are the last questionnaire step (see
    // CLAUDE.md), collected right before this submit -- if the questions
    // themselves aren't done, send back to the start of the flow. A session
    // saved before the consent notice existed has no consent version: send
    // it to the intro/contact step so the person can read and agree.
    if (!isSectionComplete("what_matters", stored.answers)) {
      router.replace("/questionnaire/core-requirements");
      return;
    }
    if (!stored.intro || !stored.intro.consent_notice_version) {
      router.replace("/questionnaire/intro");
      return;
    }

    // Refresh or "back" with nothing changed: show the shortlist they already
    // have. Submitting again would store a duplicate and count a second view.
    const previous = loadResult();
    if (previous) {
      responseId.current = previous.response_id;
      setRecommendOutput(previous.output);
      setRecommendationResultId(previous.result_id);
      const pending = loadPendingClaim();
      if (pending?.response_id === previous.response_id) setClaim(pending);
      if (previous.output.shortlist.length > 0) fetchWriteup(previous.result_id);
      setStep("results");
      return;
    }

    setStep("thinking");
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: stored.answers,
          top_n: 3,
          name: stored.intro.name,
          pincode: stored.intro.pincode,
          phone_number: stored.intro.phone_number,
          consent_notice_version: stored.intro.consent_notice_version,
          utm: readUtm(),
        }),
      });
      if (!res.ok) throw new Error("recommend failed");
      const json: RecommendResponse = await res.json();

      setRecommendOutput(json);
      setRecommendationResultId(json.recommendation_result_id);
      setRecommendReady(true);
      responseId.current = json.questionnaire_response_id;
      // Only the shortlist itself is kept; the claim token has its own store.
      const { claim_token: _token, persona: _persona, ...output } = json;
      saveResult({ response_id: json.questionnaire_response_id, result_id: json.recommendation_result_id }, output);

      // Keep the secret that lets this browser save this search later.
      if (json.claim_token && json.persona) {
        const pending: PendingClaim = {
          response_id: json.questionnaire_response_id,
          claim_token: json.claim_token,
          persona: json.persona,
        };
        savePendingClaim(pending);
        setClaim(pending);
      }

      // shortlist_size=0 is a real product-quality signal worth its own
      // event, not just a smaller number on results_viewed -- it's the
      // exact failure mode a thin/broken structural filter produces, and
      // it's invisible in a plain pageview count.
      trackEvent("results_viewed", {
        shortlist_size: json.shortlist.length,
        skipped_no_data_count: json.cars_skipped_no_review_data.length,
      });
      if (json.shortlist.length === 0) trackEvent("recommendation_empty");

      if (json.shortlist.length > 0) fetchWriteup(json.recommendation_result_id);
    } catch {
      setStep("error");
    }
  }, [router, fetchWriteup]);

  const openSaved = useCallback(
    async (id: string) => {
      setStep("thinking");
      try {
        const res = await fetch(`/api/saved-searches/${id}/open`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: "{}",
        });
        if (res.status === 401) {
          setStep("signin");
          return;
        }
        if (res.status === 404) {
          setStep("gone");
          return;
        }
        if (!res.ok) throw new Error("open failed");
        const json: RecommendResponse = await res.json();

        setRecommendOutput(json);
        setRecommendationResultId(json.recommendation_result_id);
        setSavedInfo({ saved: json.saved_search ?? null, diff: json.diff ?? null });
        setRecommendReady(true);
        trackEvent("saved_search_open", { changed: !!json.diff?.changed });

        // Reuse the stored write-up when the shortlist is unchanged; otherwise write a new one.
        if (json.writeup) setWriteup(json.writeup);
        else fetchWriteup(json.recommendation_result_id);
      } catch {
        setStep("error");
      }
    },
    [fetchWriteup],
  );

  useEffect(() => {
    if (submitted.current) return;
    submitted.current = true;
    if (source.kind === "fresh") void submitFresh();
    else void openSaved(source.id);
  }, [source, submitFresh, openSaved]);

  // Hide a car from this search (the next best one takes its place), or bring
  // a hidden one back. The server re-runs the scoring with the veto and
  // updates the same result row, so a new write-up is requested afterwards.
  async function setCarHidden(carId: string, hide: boolean) {
    if (!recommendationResultId || hidingCarId) return;
    setHidingCarId(carId);
    setHideError(false);
    try {
      const res = await fetch("/api/recommend/hide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recommendation_result_id: recommendationResultId,
          car_id: carId,
          action: hide ? "hide" : "unhide",
        }),
      });
      if (!res.ok) throw new Error("hide failed");
      const json: RecommendOutput = await res.json();
      trackEvent(hide ? "car_hidden" : "car_unhidden", {
        car_id: carId,
        rank: (recommendOutput?.shortlist.findIndex((c) => c.car_id === carId) ?? -1) + 1,
        shortlist_size: json.shortlist.length,
      });
      setRecommendOutput(json);
      setWriteup(null);
      setWriteupError(false);
      // A fresh search re-submits from this tab's saved answers on reload, so
      // keep the hidden list there too.
      if (source.kind === "fresh") {
        saveAnswers({ [HIDDEN_CARS_KEY]: (json.hidden_cars ?? []).map((c) => c.car_id) }, []);
        if (responseId.current) saveResult({ response_id: responseId.current, result_id: recommendationResultId }, json);
      }
      if (json.shortlist.length > 0) fetchWriteup(recommendationResultId);
    } catch {
      setHideError(true);
    } finally {
      setHidingCarId(null);
    }
  }

  // Runs the same request again. The answers are still stored, so a passing
  // network or server problem never costs anyone their 12 answers.
  function retry() {
    if (source.kind === "fresh") void submitFresh();
    else void openSaved(source.id);
  }

  function restart() {
    clearQuestionnaireState();
    router.push("/");
  }

  const busy = step === "loading" || step === "thinking";
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  if (busy) {
    return <ThinkingBridge ready={recommendReady} onDone={() => setStep("results")} />;
  }

  if (step === "signin") {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="font-display text-2xl font-extrabold tracking-[-0.02em] text-balance text-ink">Sign in to open this saved search.</p>
        <p className="mt-2 text-ink-soft">Your saved searches are only visible to you.</p>
        <SigninButton next={source.kind === "saved" ? `/saved/${source.id}` : "/"} />
      </main>
    );
  }

  if (step === "gone") {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="font-display text-2xl font-extrabold tracking-[-0.02em] text-balance text-ink">This saved search no longer exists.</p>
        <p className="mt-2 text-ink-soft">It may have been deleted from another device.</p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-xl border border-border px-6 py-3 text-sm font-medium text-ink-soft transition hover:border-accent-rust/50 hover:text-ink"
        >
          Back to home
        </Link>
      </main>
    );
  }

  if (step === "error") {
    return (
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="font-display text-2xl font-extrabold tracking-[-0.02em] text-balance text-ink">
          {source.kind === "saved"
            ? "Couldn't re-run this search."
            : "Something went wrong generating your recommendations."}
        </p>
        <p className="mt-2 text-ink-soft">
          {source.kind === "saved"
            ? "Your saved search is safe. Please try again in a moment."
            : "This is on us, not your answers. They are safe, so just try again."}
        </p>
        <button
          onClick={retry}
          className="mt-6 rounded-lg bg-accent-rust px-7 py-3 text-sm font-semibold text-stage transition hover:brightness-110"
        >
          Try again
        </button>
        {source.kind === "fresh" && (
          <button
            onClick={restart}
            className="mt-4 block w-full text-sm text-ink-faint underline decoration-dotted underline-offset-4 hover:text-ink-soft"
          >
            Start over with new answers
          </button>
        )}
      </main>
    );
  }

  if (!recommendOutput || !recommendationResultId) return null;

  if (step === "results") {
    return (
      <ResultsScreen
        recommendOutput={recommendOutput}
        recommendationResultId={recommendationResultId}
        writeup={writeup}
        writeupError={writeupError}
        topSlot={
          source.kind === "fresh" ? (
            <SaveSearchPrompt claim={claim} />
          ) : (
            <SavedSearchBanner saved={savedInfo?.saved ?? null} diff={savedInfo?.diff ?? null} />
          )
        }
        onSelectCar={(carId) => {
          trackEvent("evidence_drilldown_view", { car_id: carId });
          setSelectedCarId(carId);
          setStep("detail");
        }}
        onCompare={() => {
          trackEvent("compare_view_used");
          setStep("compare");
        }}
        onRestart={restart}
        onHideCar={(carId) => void setCarHidden(carId, true)}
        onUnhideCar={(carId) => void setCarHidden(carId, false)}
        hidingCarId={hidingCarId}
        hideError={hideError}
      />
    );
  }

  if (step === "detail" && selectedCarId) {
    const candidate = recommendOutput.shortlist.find((c) => c.car_id === selectedCarId);
    return (
      <CarDetail
        recommendationResultId={recommendationResultId}
        carId={selectedCarId}
        fallbackLabel={candidate ? `${candidate.brand} ${candidate.car_model}` : ""}
        onBack={() => setStep("results")}
      />
    );
  }

  if (step === "compare") {
    return (
      <CompareView
        recommendationResultId={recommendationResultId}
        recommendOutput={recommendOutput}
        onBack={() => setStep("results")}
      />
    );
  }

  return null;
}

/** The results flow under the site's top bar, so people can always get out to the rest of the site. */
export default function ResultsFlow({ source }: { source: ResultsSource }) {
  const [busy, setBusy] = useState(true);
  return (
    <div className="min-h-screen bg-paper">
      {!busy && <SiteHeader account />}
      <ResultsFlowInner source={source} onBusyChange={setBusy} />
    </div>
  );
}

function SigninButton({ next }: { next: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="mt-6 rounded-lg bg-accent-rust px-7 py-3.5 text-[15px] font-semibold text-charcoal-950 shadow-glow-sm transition hover:brightness-110"
      >
        Sign in
      </button>
      <AuthSheet open={open} onClose={() => setOpen(false)} next={next} heading="Sign in" source="saved_page" />
    </>
  );
}
