"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import StepProgress from "../../../components/StepProgress";
import StepQuestionForm from "../../../components/StepQuestionForm";
import FindStartChoice from "../../../components/FindStartChoice";
import { loadQuestionnaireState, type QuestionnaireState } from "../../../lib/questionnaireStore";
import { trackEvent } from "../../../lib/analytics";

export default function CoreRequirementsPage() {
  const router = useRouter();
  const [state, setState] = useState<QuestionnaireState | null>(null);

  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    // ?start=zero (from Compare my cars' "Find my car" links) skips the
    // "cars in mind?" question: they just came from that path.
    if (new URLSearchParams(window.location.search).get("start") === "zero") setChosen(true);
    setState(loadQuestionnaireState());
  }, [router]);

  if (!state) return null;

  // A fresh start asks first whether they already have cars in mind. Anyone
  // coming back to this step (answers already saved) goes straight on.
  if (!chosen && Object.keys(state.answers).length === 0) {
    return (
      <div className="min-h-screen bg-paper">
        <FindStartChoice onFromZero={() => setChosen(true)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <StepProgress current={1} />
      <StepQuestionForm
        section="core_requirements"
        sectionLabel="Core requirements"
        initialAnswers={state.answers}
        initialSkipped={state.skipped}
        priorProfileEntries={[]}
        transitionMessage="Budget, fuel, seating, transmission — the non-negotiables are locked in."
        backHref="/"
        onSectionComplete={() => {
          trackEvent("questionnaire_step1_done");
          router.push("/questionnaire/everyday-driving");
        }}
      />
    </div>
  );
}
