import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabaseClient";

const VALID_REACTIONS = ["makes_sense", "not_quite", "not_expected"] as const;
type Reaction = (typeof VALID_REACTIONS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/decide/feedback -- "does this verdict feel right?" on a Compare
 * my cars result (/decide). Same two shapes as /api/feedback:
 * - {decide_run_id, reaction}: insert, fired the moment a reaction is tapped.
 *   Returns the new row's id.
 * - {id, comment}: patch an optional comment onto that row.
 * Stored in decide_feedback (service role only).
 */
export async function POST(req: NextRequest) {
  let body: { decide_run_id?: unknown; reaction?: unknown; id?: unknown; comment?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const supabase = getSupabaseServerClient();

  if (typeof body.id === "string" && typeof body.comment === "string") {
    if (!UUID.test(body.id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
    const comment = body.comment.trim().slice(0, 500);
    const { error } = await supabase.from("decide_feedback").update({ comment: comment || null }).eq("id", body.id);
    if (error) return NextResponse.json({ error: "Failed to save comment" }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (typeof body.decide_run_id !== "string" || !UUID.test(body.decide_run_id)) {
    return NextResponse.json({ error: "Missing 'decide_run_id'" }, { status: 400 });
  }
  if (typeof body.reaction !== "string" || !VALID_REACTIONS.includes(body.reaction as Reaction)) {
    return NextResponse.json({ error: "Invalid 'reaction'" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("decide_feedback")
    .insert({ decide_run_id: body.decide_run_id, reaction: body.reaction })
    .select("id")
    .single();
  if (error) return NextResponse.json({ error: "Failed to save feedback" }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
