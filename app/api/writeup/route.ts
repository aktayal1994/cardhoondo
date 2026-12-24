import { NextRequest, NextResponse } from "next/server";
import { deriveWeightVector } from "../../../lib/scoring/questionnaireWeights";
import { scoreCar } from "../../../lib/scoring/scoreRecommendation";
import { fetchRecommendationData } from "../../../lib/data/fetchRecommendationData";
import { generateWriteup, type WriteupCarInput, type WriteupOutput } from "../../../lib/llm/writeup";
import { getSupabaseServerClient } from "../../../lib/supabaseClient";
import { UUID_RE } from "../../../lib/saved/items";
import { threeInBack, type RecommendCandidate, type RecommendOutput } from "../../../lib/scoring/recommend";

/** One plain line for the write-up when three will sit in the back.
 * Reads the multiplier stored with the result (absent before 24 Oct 2026). */
function rearRoomNote(answers: Record<string, unknown>, mult: number | undefined): string | undefined {
  if (!threeInBack(answers as never) || mult == null) return undefined;
  if (mult >= 0.999) return "long wheelbase, good back-seat room";
  if (mult >= 0.85) return "back seat is adequate but not generous";
  return "compact back seat, tight for three adults across";
}

/** Which cars, in which order: a stored write-up is only reused when it was
 * written for exactly the shortlist the row holds now. */
const carsKey = (cars: { car_id: string; variant_id: string }[] | undefined) =>
  (cars ?? []).map((c) => `${c.car_id}|${c.variant_id}`).join(",");

interface WriteupRequestBody {
  recommendation_result_id: string;
}

/**
 * POST /api/writeup -- the live-API-call replacement for
 * .claude/skills/recommendation-writeup/SKILL.md. Takes the id of a
 * recommendation_results row already produced by /api/recommend, recomputes
 * each shortlisted car's FULL facet breakdown (not the top-5-capped version
 * stored in that row's `shortlist` json), asks the write-up LLM (Gemini --
 * see docs/llm_provider_decision.md) for just the prose parts, and saves the
 * combined result back onto the same row.
 *
 * Split into its own call (rather than folded into /api/recommend) so the
 * client can render the shortlist immediately and show the narrative
 * arriving a moment later -- matches the frontend prototype's "thinking
 * bridge" -> results pacing (CLAUDE.md, "Frontend — Questionnaire & Results
 * Prototype").
 */
export async function POST(req: NextRequest) {
  let body: WriteupRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body?.recommendation_result_id || !UUID_RE.test(body.recommendation_result_id)) {
    return NextResponse.json({ error: "Missing or invalid 'recommendation_result_id'" }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();

  const { data: resultRow, error: resultErr } = await supabase
    .from("recommendation_results")
    .select("id, shortlist, writeup, questionnaire_responses(answers)")
    .eq("id", body.recommendation_result_id)
    .single();
  if (resultErr || !resultRow) {
    return NextResponse.json({ error: "recommendation_result_id not found" }, { status: 404 });
  }

  const shortlist = (resultRow.shortlist as RecommendOutput).shortlist as RecommendCandidate[];
  // Already written for this exact shortlist: hand it back instead of paying
  // for the same summary again (refresh, back button, repeated calls).
  const stored = resultRow.writeup as WriteupOutput | null;
  if (stored?.recommendations?.length && carsKey(stored.recommendations) === carsKey(shortlist)) {
    return NextResponse.json(stored);
  }
  const carsSkippedNoReviewData = (resultRow.shortlist as RecommendOutput).cars_skipped_no_review_data ?? [];
  const answers = (resultRow as any).questionnaire_responses?.answers;
  if (!answers) {
    return NextResponse.json({ error: "Underlying questionnaire response not found" }, { status: 500 });
  }

  const weights = deriveWeightVector(answers);
  const { facetScoresByCar, brandFacetScoresByBrand } = await fetchRecommendationData();

  const writeupInputs: WriteupCarInput[] = shortlist.map((c, idx) => {
    const facetScores = facetScoresByCar[c.car_id] ?? [];
    const brand = c.car_id.split("_")[0];
    const brandFacetScores = brandFacetScoresByBrand[brand] ?? null;
    const fullScore = scoreCar(facetScores, weights, c.powertrain_id, c.variant_id, brandFacetScores);
    return {
      rank: idx + 1,
      car_id: c.car_id,
      brand: c.brand,
      car_model: c.car_model,
      variant_id: c.variant_id,
      powertrain_id: c.powertrain_id,
      price_on_road: c.price_on_road,
      score: fullScore,
      rear_room_note: rearRoomNote(answers, c.rear_room_multiplier),
    };
  });

  let writeup;
  try {
    writeup = await generateWriteup(answers, writeupInputs, carsSkippedNoReviewData);
  } catch (err) {
    console.error("write-up generation failed:", (err as Error).message);
    return NextResponse.json({ error: "Write-up generation failed" }, { status: 502 });
  }

  const { error: updateErr } = await supabase
    .from("recommendation_results")
    .update({ writeup, llm_provider: writeup.llm_provider })
    .eq("id", resultRow.id);
  if (updateErr) {
    // The visitor still gets their summary if only saving it failed.
    console.error("write-up save failed:", updateErr.message);
  }

  return NextResponse.json(writeup);
}
