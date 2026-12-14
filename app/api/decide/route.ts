import { NextResponse } from "next/server";
import { QUESTIONS } from "../../../lib/questions";
import { PRIORITY_BALANCED, type QuestionnaireAnswers } from "../../../lib/scoring/questionnaireWeights";
import { DECIDE_MAX_CARS, DECIDE_MIN_CARS, runDecision } from "../../../lib/decide/runDecision";
import { DECIDE_QUESTION_IDS } from "../../../lib/decide/types";
import { BUDGET_SLIDER_MIN, BUDGET_SLIDER_TOP } from "../../../lib/scoring/recommend";
import { getSupabaseServerClient } from "../../../lib/supabaseClient";
import { isValidPhoneNumber, isValidPincode } from "../../../lib/validation";
import { isAcceptedNoticeVersion } from "../../../lib/consent";

/**
 * POST /api/decide -- rank the cars (one or more) the buyer already has in mind against
 * how they drive. Body: { car_ids: string[], answers: {question_id: value} }.
 * Standalone /decide sends no personal details; since 14 Dec 2026 its runs
 * are still stored in decide_runs, anonymously (respondent_id null), with
 * `entry` saying where the run started, so its use and feedback can be read.
 *
 * The "I have cars in mind" path of Find my car (Dec 2026) also sends
 * name, pincode, phone_number and consent_notice_version, exactly as
 * /api/recommend takes them: then the respondent and consent are recorded
 * (consent source "decide"), prices are for the pincode's city, and the run
 * is stored in decide_runs. Contact details without a recognised consent
 * version are refused.
 */
export async function POST(request: Request) {
  let body: {
    car_ids?: unknown;
    answers?: unknown;
    name?: unknown;
    pincode?: unknown;
    phone_number?: unknown;
    consent_notice_version?: unknown;
    utm?: unknown;
    entry?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const ids = Array.isArray(body.car_ids) ? body.car_ids : [];
  const carIds = Array.from(new Set(ids.filter((x): x is string => typeof x === "string" && /^[a-z0-9_]{2,60}$/.test(x))));
  if (carIds.length < DECIDE_MIN_CARS || carIds.length > DECIDE_MAX_CARS || carIds.length !== ids.length) {
    return NextResponse.json({ error: "Pick at least one car." }, { status: 400 });
  }

  const raw = (body.answers && typeof body.answers === "object" ? body.answers : {}) as Record<string, unknown>;
  const answers: QuestionnaireAnswers = {};
  for (const id of DECIDE_QUESTION_IDS) {
    const q = QUESTIONS.find((x) => x.id === id);
    const value = raw[id];
    if (!q || value == null) continue;
    if (q.type === "range") {
      // [min lakh, max lakh] from the budget slider.
      const nums = Array.isArray(value) && value.length === 2 ? value.map((v) => (typeof v === "string" ? parseFloat(v) : NaN)) : [];
      if (nums.length !== 2 || nums.some((n) => !Number.isFinite(n) || n < BUDGET_SLIDER_MIN || n > BUDGET_SLIDER_TOP) || nums[0] >= nums[1]) return bad(id);
      answers[id] = (value as string[]).map(String);
      continue;
    }
    const allowed = new Set(q.options.map((o) => o.value));
    if (q.type === "single") {
      if (typeof value !== "string" || !allowed.has(value)) return bad(id);
      answers[id] = value;
    } else {
      if (!Array.isArray(value) || value.some((v) => typeof v !== "string" || !allowed.has(v))) return bad(id);
      const list = Array.from(new Set(value as string[]));
      if (q.maxSelect && list.length > q.maxSelect) return bad(id);
      if (list.length) answers[id] = list;
    }
  }
  // Always a v4 answer set, so the v4 weighting rules apply.
  if (!answers.q_priorities) answers.q_priorities = [PRIORITY_BALANCED];

  // Contact details: all three or none.
  const hasContact = body.phone_number != null || body.name != null || body.pincode != null;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  const pincode = typeof body.pincode === "string" ? body.pincode : "";
  const phone = typeof body.phone_number === "string" ? body.phone_number : "";
  if (hasContact) {
    if (!name || !isValidPincode(pincode) || !isValidPhoneNumber(phone)) {
      return NextResponse.json({ error: "Please check your name, pincode and phone number." }, { status: 400 });
    }
    if (!isAcceptedNoticeVersion(body.consent_notice_version as string | undefined)) {
      return NextResponse.json({ error: "Consent required" }, { status: 400 });
    }
  }

  try {
    const supabase = getSupabaseServerClient();
    let respondentId: string | null = null;
    if (hasContact) {
      const { data: respondent, error: respondentErr } = await supabase
        .from("respondents")
        .upsert({ phone_number: phone, name, pincode, last_seen_at: new Date().toISOString() }, { onConflict: "phone_number" })
        .select("id")
        .single();
      if (respondentErr) throw new Error(`respondent: ${respondentErr.message}`);
      respondentId = respondent.id;
      // Fail closed, as /api/recommend does: no consent record, no result.
      const { error: consentErr } = await supabase
        .from("consent_records")
        .upsert(
          { respondent_id: respondentId, notice_version: body.consent_notice_version, source: "decide" },
          { onConflict: "respondent_id,notice_version,source", ignoreDuplicates: true },
        );
      if (consentErr) throw new Error(`consent: ${consentErr.message}`);
    }

    const result = await runDecision(carIds, answers, { pincode: hasContact ? pincode : null });

    // Every run is stored: with the respondent on the cars-in-mind path,
    // anonymously otherwise. Its id lets the result page attach feedback.
    let runId: string | null = null;
    {
      const { data: run, error: runErr } = await supabase.from("decide_runs").insert({
        respondent_id: respondentId,
        car_ids: carIds,
        answers,
        ranked: result.cars.map((c) => ({ car_id: c.car_id, rank: c.rank, variant_id: c.variant_id, price_on_road: c.price_on_road })),
        not_fit: result.not_fit.map((n) => n.car_id),
        suggestion_car_id: result.suggestion?.car_id ?? null,
        price_city: result.price_city,
        utm: cleanUtm(body.utm),
        entry: hasContact ? "find_my_car" : cleanEntry(body.entry),
      }).select("id").single();
      // The buyer still gets their answer if only this log write fails.
      if (runErr) console.error("decide_runs insert failed:", runErr.message);
      else runId = run.id;
    }
    return NextResponse.json({ ...result, run_id: runId });
  } catch (e) {
    console.error("decide failed:", (e as Error).message);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

function bad(id: string) {
  return NextResponse.json({ error: `Invalid answer for ${id}.` }, { status: 400 });
}

/** Where an anonymous run started: a short page-kind label, else "direct". */
function cleanEntry(raw: unknown): string {
  return typeof raw === "string" && /^[a-z_]{2,30}$/.test(raw) ? raw : "direct";
}

/** Keep only the five known campaign labels, as short strings (as /api/recommend). */
function cleanUtm(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object") return null;
  const out: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "string" && v) out[k] = v.slice(0, 100);
  }
  return Object.keys(out).length > 0 ? out : null;
}
