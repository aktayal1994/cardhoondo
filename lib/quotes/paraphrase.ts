import { createHash } from "node:crypto";
import paraphrases from "./paraphrases.json";

/**
 * Reviewers' words are never shown verbatim on the site (copyright, founder's
 * decision 28 Nov 2026). Every evidence quote is rewritten once, offline, by
 * scripts/paraphrase_quotes.ts into a short neutral statement in our own words
 * that keeps the meaning and any figures; the result lives in paraphrases.json,
 * keyed by quoteKey(). Pages call paraphraseOf(raw); a quote with no rewrite
 * yet returns null and is simply not shown. Server-only (node:crypto).
 */

const MAP = paraphrases as Record<string, string>;

/** Stable key for a raw evidence_quote: whitespace-collapsed, outer quote marks stripped, lowercased. */
export function quoteKey(raw: unknown): string {
  const norm = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“”']+|["“”']+$/g, "")
    .trim()
    .toLowerCase();
  return createHash("sha1").update(norm).digest("hex").slice(0, 16);
}

/** Our own-words version of a reviewer's remark, or null if it has not been rewritten yet. */
export function paraphraseOf(raw: unknown): string | null {
  return MAP[quoteKey(raw)] ?? null;
}

const OWN = new Set(Object.values(MAP));

/**
 * For text stored before display (shared-result snapshots, the complaints
 * study): returns our rewrite if `text` is an original remark, `text` itself
 * if it already is one of our rewrites, else null (never shown).
 */
export function ownWords(text: unknown): string | null {
  const s = String(text ?? "").trim();
  if (!s) return null;
  if (OWN.has(s)) return s;
  return paraphraseOf(s);
}
