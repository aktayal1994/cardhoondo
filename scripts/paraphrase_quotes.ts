/**
 * Rewrites every review evidence quote into our own words with Gemini and
 * stores the result in lib/quotes/paraphrases.json (see lib/quotes/paraphrase.ts).
 * Resumable: quotes already in the file are skipped. Run from web/:
 *   npx --yes tsx scripts/paraphrase_quotes.ts [--limit N]
 * Re-run after importing new claims, then redeploy.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { quoteKey } from "../lib/quotes/paraphrase";

const OUT = "lib/quotes/paraphrases.json";
const BATCH = 40;
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 4);
const MODEL = "gemini-flash-latest";

const env: Record<string, string> = {};
for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg > 0 ? Number(process.argv[limitArg + 1]) : Infinity;

async function allQuotes(): Promise<string[]> {
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("review_claims").select("evidence_quote").range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) if (r.evidence_quote) out.push(String(r.evidence_quote));
    if (!data || data.length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("facet_scores").select("evidence").range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) for (const e of (r.evidence as any[]) ?? []) if (e?.quote) out.push(String(e.quote));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const PROMPT = (items: string[]) => `You rewrite remarks from Indian car owners and car reviewers (taken from YouTube video transcripts) so a car-buying website can summarise them without copying anyone's words.

For each remark, write ONE short sentence (at most 30 words) in your own words that keeps exactly the same meaning and opinion.
Rules:
- Keep every figure exactly (mileage like 14-15 km/l, prices, kilometres, years, speeds).
- Add nothing that is not in the remark. Do not soften or strengthen the opinion.
- Do not reuse the speaker's phrasing; restructure the sentence and use different words, plain Indian English.
- Write it as a neutral statement about the car, not in first person ("The rear seat is roomy for two adults", not "I found the rear seat roomy"). If the remark is second-hand (e.g. "my wife says"), keep that ("The owner's wife finds ...").
- No quotation marks, no em dashes, no emojis.
- If a remark is not about the car at all or is unintelligible, return an empty string for it.

Return ONLY JSON: {"items":[{"i":0,"t":"..."}, ...]} with one entry per remark, same order.

Remarks:
${items.map((t, i) => `${i}. ${t.replace(/\s+/g, " ").trim()}`).join("\n")}`;

async function callGemini(items: string[]): Promise<string[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT(items) }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.5 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const parsed = JSON.parse(text) as { items: { i: number; t: string }[] };
      const out = new Array(items.length).fill("");
      for (const it of parsed.items ?? []) if (it.i >= 0 && it.i < items.length) out[it.i] = String(it.t ?? "");
      return out;
    } catch (e) {
      console.error(`batch attempt ${attempt} failed: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
    }
  }
  return new Array(items.length).fill("");
}

function clean(t: string): string {
  return t.replace(/[—–]/g, ", ").replace(/["“”]/g, "").replace(/\s+/g, " ").replace(/ ,/g, ",").trim();
}

async function main() {
  const map: Record<string, string> = JSON.parse(readFileSync(OUT, "utf8"));
  const todo = new Map<string, string>();
  for (const q of await allQuotes()) {
    const k = quoteKey(q);
    if (!map[k] && !todo.has(k) && q.trim().length >= 10) todo.set(k, q);
  }
  const entries = [...todo.entries()].slice(0, LIMIT);
  console.log(`${Object.keys(map).length} done, ${todo.size} to do, running ${entries.length}`);
  const batches: [string, string][][] = [];
  for (let i = 0; i < entries.length; i += BATCH) batches.push(entries.slice(i, i + BATCH));
  let done = 0;
  let next = 0;
  async function worker() {
    while (next < batches.length) {
      const b = batches[next++];
      const outs = await callGemini(b.map(([, q]) => q));
      b.forEach(([k], i) => {
        const t = clean(outs[i]);
        if (t.length >= 8) map[k] = t;
      });
      done += b.length;
      writeFileSync(OUT, JSON.stringify(map, null, 0));
      console.log(`${done}/${entries.length}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  writeFileSync(OUT, JSON.stringify(map, null, 0));
  console.log(`finished: ${Object.keys(map).length} paraphrases in ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
