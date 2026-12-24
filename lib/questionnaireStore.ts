/**
 * Persists questionnaire progress across real page navigations. Each of the
 * 4 steps (core requirements / everyday driving / what matters / intro --
 * name+pincode+phone+consent, last in the flow) is now its own route (see
 * app/questionnaire/*), so state can't just live in
 * a single component's React state the way the old single-page
 * QuestionnaireFlow did -- a route change unmounts the page. sessionStorage
 * is the right lifetime here: survives back/forward and refresh within the
 * tab, clears when the tab closes, no server/account needed for a fake-door
 * flow with no auth.
 */
import type { QuestionnaireAnswers } from "./scoring/questionnaireWeights";
import type { IntroValues } from "../components/IntroStep";
import type { RecommendOutput } from "./scoring/recommend";

const STORAGE_KEY = "cardhoondo_questionnaire_v1";

/** The answer the server gave for a set of answers, so refreshing or coming
 * back to /results shows it again instead of submitting a second time. */
export interface StoredResult {
  key: string;
  at: number;
  response_id: string;
  result_id: string;
  output: RecommendOutput;
}

const RESULT_TTL_MS = 60 * 60 * 1000;

export interface QuestionnaireState {
  intro: IntroValues | null;
  answers: QuestionnaireAnswers;
  skipped: string[];
  result?: StoredResult | null;
}

const EMPTY_STATE: QuestionnaireState = { intro: null, answers: {}, skipped: [] };

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function loadQuestionnaireState(): QuestionnaireState {
  if (!isBrowser()) return EMPTY_STATE;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw);
    return {
      intro: parsed.intro ?? null,
      answers: parsed.answers ?? {},
      skipped: Array.isArray(parsed.skipped) ? parsed.skipped : [],
      result: parsed.result ?? null,
    };
  } catch {
    return EMPTY_STATE;
  }
}

function saveQuestionnaireState(state: QuestionnaireState) {
  if (!isBrowser()) return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: progress just isn't kept across a refresh.
  }
}

export function saveIntro(intro: IntroValues) {
  const state = loadQuestionnaireState();
  saveQuestionnaireState({ ...state, intro });
}

/** Merges (not replaces) into whatever's already stored, so completing one
 * step never loses another step's answers. */
export function saveAnswers(answers: QuestionnaireAnswers, skipped: string[]) {
  const state = loadQuestionnaireState();
  saveQuestionnaireState({
    ...state,
    answers: { ...state.answers, ...answers },
    skipped: Array.from(new Set([...state.skipped, ...skipped])),
  });
}

/** Everything the shortlist depends on; any changed answer or detail gives a new key. */
function submissionKey(state: QuestionnaireState): string {
  const answers = Object.entries(state.answers)
    .filter(([, v]) => v != null && !(Array.isArray(v) && v.length === 0))
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([answers, state.intro]);
}

/** Call after the answers behind `output` are stored, so the key matches them. */
export function saveResult(ids: { response_id: string; result_id: string }, output: RecommendOutput) {
  const state = loadQuestionnaireState();
  saveQuestionnaireState({ ...state, result: { ...ids, output, at: Date.now(), key: submissionKey(state) } });
}

/** The stored shortlist, if it is recent and nothing has been changed since. */
export function loadResult(): StoredResult | null {
  const state = loadQuestionnaireState();
  const r = state.result;
  if (!r?.output?.shortlist || Date.now() - r.at > RESULT_TTL_MS || r.key !== submissionKey(state)) return null;
  return r;
}

export function clearQuestionnaireState() {
  if (!isBrowser()) return;
  window.sessionStorage.removeItem(STORAGE_KEY);
}
