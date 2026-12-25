# CarDhoondo Real Frontend — Build Log

*Working log for the real Next.js questionnaire → results build (Aug 8 2026 onward). Updated after every block so a future session (or a context reset mid-session) can resume without re-deriving decisions. This is a build-tracking scratch doc, not a design source of truth — CLAUDE.md's "Frontend — Questionnaire & Results Prototype" section is still the reference for *why* each UX decision was made; this file tracks *what's been coded* against that reference.*

## Status at a glance

| Block | Status | Files |
|---|---|---|
| 0. Tailwind v4 + design tokens | ✅ done | `postcss.config.mjs`, `app/globals.css` |
| 1. Questions config + verdict helpers | ✅ done | `lib/questions.ts`, `lib/verdict.ts` |
| 2. Landing screen | ✅ done | `components/LandingScreen.tsx` |
| 3. Question card / chip UI | ✅ done | `components/QuestionCard.tsx`, `lib/questions.ts` (+`isAnswerComplete`) |
| 4. Questionnaire flow orchestration | ✅ done | `components/QuestionnaireFlow.tsx` |
| 5. Thinking bridge | ✅ done | `components/ThinkingBridge.tsx` |
| 6. Results screen | ✅ done | `components/ResultsScreen.tsx`, `lib/format.ts` |
| 7. Evidence drill-down | ✅ done | `components/CarDetail.tsx`, `app/api/car-detail/route.ts`, `lib/format.ts` (+`humanize`) |
| 8. Compare view | ✅ done | `components/CompareView.tsx` |
| 9. Top-level state machine | ✅ done | `app/page.tsx`, `app/layout.tsx` |
| 10. Browser verification | ✅ done | — |

**If resuming cold**: read this file top to bottom, then check the "Status at a glance" table for the first non-✅ row — that's where to pick up. Each block's section below has the exact decisions made so you don't need to re-derive them.

---

## Backend context (already done, don't redo)

- `/api/recommend` and `/api/writeup` are live and verified against real Supabase data (see CLAUDE.md's "Backend" section). `/api/recommend` needs no LLM key; `/api/writeup` needs `GEMINI_API_KEY` in `web/.env.local` (present but was hitting a `limit: 0` free-tier quota error as of Aug 8 — may or may not be resolved by the time frontend wiring reaches Block 9/10; if it's still failing, results screen must still degrade gracefully — see Block 6 notes).
- Exact request/response shapes are in `web/lib/scoring/recommend.ts` (`RecommendOutput`/`RecommendCandidate`), `web/lib/scoring/types.ts` (`ScoreResult`/`ScoreBreakdownItem`), `web/lib/llm/writeup.ts` (`WriteupOutput`/`WriteupCarOutput`/`WriteupFacetEntry`).
- `QuestionnaireAnswers` type (`web/lib/scoring/questionnaireWeights.ts`) is `Record<string, string | string[]>` — question ids are the literal keys used in `WEIGHT_RULES` and `recommend.ts`'s `passesStructuralFilters` (`q1_usage`, `q2_trip_pattern`, `q3_fuel`, `q4_budget`, `q5_seating`, `q6_who_rides`, `q7_top2_priorities` (array, exactly 2), `q8_compromise`, `q9_frustration`, `q10_parking`, `q11_exciting_feature`, `q12_service_cost_priority`, `q13_ownership_duration`). **These exact string keys and option strings must match `WEIGHT_RULES`/`passesStructuralFilters` verbatim** (case-sensitive) or scoring silently no-ops for that answer.

## Block 0 — Tailwind v4 + design tokens (done)

- Installed `tailwindcss@4.3.3`, `@tailwindcss/postcss`, `postcss`, `lucide-react` under `web/`.
- Tailwind v4 uses CSS-first config, not a JS config file — `app/globals.css` uses `@import "tailwindcss";` + `@theme { ... }` for custom tokens (no `tailwind.config.ts`).
- Design tokens chosen (light theme only — dark mode not a stated requirement for this product, skipped deliberately rather than left half-done):
  - Brand: `--color-navy-*` (950→50), used for primary actions/headers.
  - Background: `--color-paper` (warm off-white `#faf8f4`), `--color-paper-raised` (white, for cards).
  - Text: `--color-ink`, `--color-ink-soft`, `--color-ink-faint`.
  - Verdict semantics (kept deliberately separate from navy brand color per CLAUDE.md's evidence-legibility precedent): `--color-positive`/`-bg` (green), `--color-negative`/`-bg` (terracotta), `--color-neutral-verdict`/`-bg` (gray).
  - `--color-accent-gold` reserved for small emphasis (e.g. "confident match" pill), not yet used anywhere.
- Utility classes added: `.animate-fade-up` (question/card entrance), `.animate-pulse-dot` (thinking bridge), both no-op under `prefers-reduced-motion: reduce`.

## Block 1 — Questions config + verdict helpers (done)

- `web/lib/questions.ts`: `QUESTIONS` array (13 entries) in actual flow order (grouped by section, not raw Q-number order), each with `id` (must match `QuestionnaireAnswers` keys exactly), `section`, `prompt`, `explainer` (plain-language, no facet/weight jargon), `icon` (lucide-react component reference), `type` (`"single" | "multi2"`), `required`, and `options[]` (each with `value` -- **must match `WEIGHT_RULES`/`passesStructuralFilters` strings verbatim** -- `label` for display, and `microcopy` adaptive reaction line). Also exports `SECTIONS` (3 entries, ordered) and helpers `questionIndex(id)`/`sectionOf(id)`.
- Section grouping decided (not specified verbatim in CLAUDE.md, chosen to balance section sizes and keep parking with the household-context questions):
  - **Your drives** (4): Q1 usage, Q2 trip pattern, Q3 fuel, Q4 budget
  - **Who it's for** (3): Q5 seating, Q6 who rides, Q10 parking
  - **What matters** (6): Q7 top-2 priorities, Q8 compromise, Q9 frustration, Q11 exciting feature, Q12 service cost, Q13 ownership duration
- Budget option **display labels** use ₹ formatting ("Under ₹5 lakh") but `value` stays the raw `<5L`/`5-10L`/etc strings `BUDGET_RANGES` in `recommend.ts` expects -- label/value deliberately decoupled here, nowhere else in the config.
- `web/lib/verdict.ts`: client-safe `verdictPhrase`, `verdictTone` (new helper, not in the backend file -- maps score to `"positive"|"negative"|"neutral"` for picking the dot color), `confidenceLabel`, `claimCountConfidence`, `confidenceSentence`. Thresholds copy `lib/llm/writeup.ts` exactly.

## Block 2 — Landing screen (done)

- `web/components/LandingScreen.tsx` -- client component, takes `onStart: () => void` prop (called by the top-level state machine in Block 9 to advance to the questionnaire).
- **Deliberately used accurate copy**, not the stale prototype's verbatim "10 questions / one clear car recommendation" text CLAUDE.md flagged as a known inconsistency needing a fix "whenever the real questionnaire ships" -- this build is that trigger, so copy here says "13 quick questions" / "2-3 cars" from the start.
- Hero headline reuses Creative A's pain hook verbatim ("Asked chacha. Asked colleagues. Watched 15 YouTube videos. Still confused which car to buy?") since it's the project's own tested ad copy, not fabricated -- ties the landing page to the same message the Instagram fake-door test is already running.
- Three trust points (no dealer commissions / no sponsored results / evidence not opinion) directly encode the project's strongest positioning lever per the market research doc.
- Plain presentational component rendered by the Block 9 state machine, not a Next.js route/page itself.

## Block 3 — Question card / chip UI (done)

- `web/components/QuestionCard.tsx` -- renders one question: icon + prompt + plain-language explainer, chip options, adaptive microcopy reaction line after a pick.
- Props: `question: QuestionDef`, `value: string | string[] | undefined`, `onChange: (value) => void` (fires on every pick with the new full/partial value), `compact?: boolean` (smaller text for edit-in-place reopen vs. the full chat card).
- **Important interface decision**: `onChange` carries no "done" signal by itself -- it fires on every tap, including the 1st tap of a multi2 question (partial state, `["Ride quality and handling"]`). Completeness is decided by the new `isAnswerComplete(question, value)` helper added to `lib/questions.ts` (single: non-empty string; multi2: array of exactly 2), which the Block 4 flow orchestrator calls after every `onChange` to decide whether to auto-advance / auto-close-edit. This split (dumb chip component + a pure completeness predicate) keeps QuestionCard reusable identically in both the main flow and edit-in-place contexts without it needing to know which mode it's in.
- multi2 caps at 2 selections; tapping a 3rd option drops the oldest ("noted" reaction still fires per tap, including deselects -- deselecting doesn't show a reaction line since there's no `option.microcopy` for "unpick").
- Not yet wired to anything -- Block 4 is the orchestrator that actually sequences questions, owns the answers map, and calls this component.

## Block 4 — Questionnaire flow orchestration (done)

- `web/components/QuestionnaireFlow.tsx` -- owns all state: `answers` (the `QuestionnaireAnswers` map), `skipped` (Set of optional question ids explicitly skipped, currently only ever `q3_fuel`), `progressIndex` (how far linearly through `QUESTIONS` the user has gotten -- no branching, matches CLAUDE.md's "questions aren't modeled as dependent on each other" decision), `editingId` (which settled question, if any, is reopened inline), `profileOpen` (mobile drawer toggle).
- **Auto-advance timing**: `commitActive`/`commitEdit` both wait 550ms after `isAnswerComplete()` goes true before actually advancing/closing -- long enough for the user to read the microcopy reaction line QuestionCard just showed, short enough not to feel laggy. Picked by feel, not from a spec; revisit if it feels off in browser testing (Block 10).
- **Edit-in-place**: settled questions render as a collapsed one-line summary (prompt + chosen label, "Edit" affordance fades in on hover) via `summarize()`. Clicking it sets `editingId`, which swaps that row for a full (compact-styled) `QuestionCard` inline -- `progressIndex` never changes during an edit, so nothing after it resets, matching the "no cascading resets" decision.
- **Header back-arrow** (`jumpToLastEdit`) opens edit mode on `QUESTIONS[progressIndex - 1]` -- the most recently settled question -- as the documented "fast undo." Disabled (opacity-0) at `progressIndex === 0`.
- **Skip affordance**: only rendered when `!question.required` (currently only Q3 fuel) -- advances `progressIndex` without writing an answer, tracked in `skipped`. If the user later edits a skipped question and actually answers it, `commitEdit` removes it from `skipped` again.
- **Sections**: `SectionDivider` renders once per section transition, computed via a `lastRenderedSection` mutable variable during the settled-questions `.map()` (reset per render, not stored in state -- fine since it's a pure derivation of `settled`, not something that needs to persist).
- **Profile sidebar vs. drawer -- avoided the prototype's exact known bug** (CLAUDE.md: sidebar wasn't hidden on mobile, duplicating the drawer): sidebar uses `hidden lg:block`, the drawer trigger button and the drawer overlay itself both use `lg:hidden`, so the two are mutually exclusive purely via Tailwind breakpoint classes regardless of `profileOpen` state -- there's no code path where both could be visible at once, even accidentally.
- `ProfilePanel` is a local sub-component (not split into its own file -- small, only used here, no reuse case yet).
- Submit button ("Show my recommendations") only renders once `progressIndex >= QUESTIONS.length`; calls `onSubmit(answers)` -- wired up by Block 9.
- **Known gap, deliberately deferred**: doesn't yet validate that Q7 (`multi2`) truly has 2 entries before allowing submit -- `isAnswerComplete` already prevents `progressIndex` from advancing past Q7 until 2 are picked, so by the time `allDone` is reachable this is structurally guaranteed; no extra guard added since it'd be dead code.

## Block 5 — Thinking bridge (done)

- `web/components/ThinkingBridge.tsx` -- props `ready: boolean` (true once the real `/api/recommend` response has actually arrived) and `onDone: () => void`.
- Cycles through 5 stage strings every 1100ms (pulsing 3-dot indicator, `.animate-pulse-dot`/`.animate-fade-up` from Block 0's globals.css), stopping at the last stage if it runs out before `ready`.
- **Doesn't call `onDone` purely on a timer** -- it waits for `ready`, then enforces a `MIN_VISIBLE_MS` (1800ms) floor from mount so a fast API response still feels like real work happened, but a slow one never gets cut off early.
- **`prefers-reduced-motion: reduce` skips the stage-cycling entirely** (checked once via `matchMedia` in a mount-only effect) and calls `onDone` as soon as `ready` flips true, no animation, no artificial minimum delay -- matches CLAUDE.md's "respects prefers-reduced-motion by skipping straight through" requirement literally.
- Purely presentational + timing -- doesn't call any API itself. Block 9's state machine is expected to kick off the `/api/recommend` fetch when this screen mounts and flip a `ready` prop once the response lands.

## Block 6 — Results screen (done)

- `web/lib/format.ts`: `formatINR(amount)` -- `en-IN` locale grouping (₹13,74,788 style), `"Price unavailable"` for null.
- `web/components/ResultsScreen.tsx`: props `recommendOutput: RecommendOutput` (always present once results screen mounts), `writeup: WriteupOutput | null` (null while pending or on failure), `writeupError: boolean` (distinguishes "still loading" from "gave up"), `onSelectCar`, `onCompare`, `onRestart`.
- **Total facet count is never hardcoded** -- imports `ALL_FACETS` from `lib/scoring/questionnaireWeights.ts` and uses `ALL_FACETS.length` (currently 46, not the "47" figure CLAUDE.md's older notes use -- the two drifted apart at some point in the TS port; using the live import means the frontend can never go stale against it, unlike a hardcoded number would). Also fixed `ThinkingBridge`'s stage copy to say "review factors" without a specific count, for the same reason.
- **Progressive enhancement / graceful Gemini-quota degradation, built specifically because we're live-blocked on that quota as of Aug 8**: each card can render in three states --
  1. `writeupCar` present → real LLM headline/narrative + `reasons_to_like`/`watch_outs` from the write-up.
  2. `writeupPending` (writeup is null, no error yet) → skeleton shimmer placeholder under a "reasons to like" list already populated from `candidate.top_contributors` (positive/negative split by `contribution` sign) via a new `fallbackEntries()` helper -- so the card is fully useful even before the write-up arrives, not just after.
  3. `writeupError` true → same deterministic fallback as (2), permanently, plus a one-line "written summary isn't available right now" note instead of an infinite skeleton. This is the actual current runtime state given the `limit: 0` Gemini quota block -- verified by construction, not yet in a live browser (that's Block 10).
  - `FacetList` renders either shape (`WriteupFacetEntry` has `verdict`/`source_mix` strings; `ScoreBreakdownItem` fallback computes `verdict` via `verdictPhrase(entry.score)` from `lib/verdict.ts`) through one component via a `"verdict" in entry` type guard, so the two data sources render identically to the user.
- Coverage bar per card: literal `facets_with_data / ALL_FACETS.length` percentage bar + "X of 46 review factors covered" caption -- the CLAUDE.md-specified "real coverage bar," not a cosmetic one.
- Confidence pill text: prefers `writeupCar.confidence_label` (server-computed) but falls back to the client-side `confidenceLabel()` (`lib/verdict.ts`) from `coverage_ratio` alone before the write-up lands -- same thresholds either way, so the pill text never visibly changes when the write-up finishes loading.
- `cars_skipped_no_review_data` (cars with literally zero facet-score rows, not just excluded-by-filter variants) surfaces as an honest one-line footer note, matching the prototype's "we'd rather tell you that than guess" precedent -- reused as-is by Block 8's compare view for its locked columns.
- Empty-shortlist state (all candidates excluded/filtered) is a distinct, deliberately calm screen -- not an error state -- with a "try different answers" path back, since an empty shortlist can be a legitimate honest outcome (over-tight filters, or a real data gap) rather than a bug.
- Not yet wired -- Block 9 owns fetching `/api/recommend`/`/api/writeup` and passing their results down as these props.

## Block 7 — Evidence drill-down (done)

- **New API route added, not just frontend**: `web/app/api/car-detail/route.ts` (`POST`, body `{recommendation_result_id, car_id}`). Necessary because neither existing route exposes the *full* per-facet breakdown -- `/api/recommend`'s `top_contributors` is capped to 5, `/api/writeup`'s `reasons_to_like`/`watch_outs` capped to 4/3. This route re-runs the exact same `scoreCar()` call `/api/writeup` already makes per shortlisted car (same weight derivation, same facet/brand data fetch), so the drill-down's numbers can never drift from what the results card shows -- it's the same computation, just unfiltered. Returns `{car_id, brand, car_model, variant_id, price_on_road, score: ScoreResult}` where `score.breakdown` is the complete array (all facets with any data, not top-N).
- `web/lib/format.ts` gained `humanize(slug)` (`"fit_finish_quality"` → `"Fit Finish Quality"`) for facet/theme display names.
- `web/components/CarDetail.tsx`: props `recommendationResultId`, `carId`, `fallbackLabel` (shown as the header while the detail fetch is in flight), `onBack`. Self-fetches from `/api/car-detail` in a `useEffect` keyed on `[recommendationResultId, carId]` (refetches cleanly if the user drills into a different car).
- Breakdown grouped by `theme` (via a `Map`, insertion-ordered by whatever order `scoreCar()`'s breakdown array already has -- currently sorted by `|contribution|` descending, so themes appear in a somewhat shuffled order rather than the taxonomy's canonical theme order; **known cosmetic gap, not fixed** -- would need either a fixed theme-order constant or a second sort pass, deferred since it doesn't affect correctness).
- Each facet renders as a card: humanized facet name, a colored verdict dot (green/gray/terracotta by the same ≥0.2/>-0.2/else thresholds as `verdictTone`) + `verdictPhrase()` text, a full confidence sentence via `confidenceSentence(claim_count)` (`"High confidence · based on 11 independent reviews"`), and up to 2 real quotes from `sample_evidence`, each with its own sentiment-colored dot (not the filled-box/dashed-outline styling CLAUDE.md notes was hard to read in the original prototype -- reused the same dot convention as the verdict badge instead, one visual language across the whole product).
- Loading/error states: 3 pulsing skeleton blocks while fetching, a plain-language error line if the fetch fails (doesn't auto-retry -- user can back out and reopen).
- Not yet wired into the top-level flow -- Block 9 needs to pass a real `recommendationResultId` (from the `/api/recommend` response) through to whichever component renders this.

## Block 8 — Compare view (done)

- `web/components/CompareView.tsx` -- props `recommendationResultId`, `recommendOutput: RecommendOutput`, `onBack`.
- **Design decision beyond what CLAUDE.md's prototype notes specify**: rather than a column-per-car "reasons/watch-outs" layout (which can't align rows across cars since each car's top contributors are different facets), this builds a genuine **shared-facet comparison table**: on mount it calls `/api/car-detail` (Block 7's new route) once per shortlisted car in parallel, computes the union of facets that have data for at least one car, ranks facets by `(carsWithData desc, totalClaims desc)`, and shows the top `MAX_ROWS = 14` as table rows -- so the rows shown are the facets most cars actually have real evidence for, not an arbitrary/fixed list. Cells without data for a given car/facet pair read "No data" rather than being blank or fabricated.
- `cars_skipped_no_review_data` render as additional table columns, visually deemphasized (`opacity-70`, gray "Not enough data yet" pill, every cell "No data") -- same honestly-locked-column precedent from CLAUDE.md's prototype notes, extended to fit a real shared-row table instead of the prototype's simpler card-only layout.
- Car names for the locked columns come from `humanize(car_id)` (e.g. `maruti_grand_vitara` → "Maruti Grand Vitara") since `cars_skipped_no_review_data` is just a list of car-id strings, not full records with brand/model.
- Sticky first column (`sticky left-0`) so the factor name stays visible while horizontally scrolling through car columns on narrow screens; a "Swipe sideways to compare →" hint shows only below `sm:`.
- N parallel `/api/car-detail` calls (one per shortlisted car, typically 2-3) -- acceptable for a compare view opened on demand, not on every results-screen load.

---

## Remaining blocks (9-10) -- not yet started as of this log entry

## Block 9 — Top-level state machine (done)

- `web/app/page.tsx` -- client component, `Step = "landing" | "questionnaire" | "thinking" | "results" | "detail" | "compare" | "error"`.
- `handleSubmit(answers)`: sets step to `"thinking"`, POSTs `/api/recommend` (`{answers, top_n: 3}`). Response type is `RecommendOutput & {questionnaire_response_id, recommendation_result_id}` (matches the exact shape confirmed by the live curl test against `/api/recommend` earlier in this session -- the two ids are spread at the top level alongside the `RecommendOutput` fields, not nested). On success: stores `recommendOutput`/`recommendationResultId`, flips `recommendReady` (drives `ThinkingBridge`'s `ready` prop), then **fires `/api/writeup` without awaiting it** -- `ThinkingBridge` transitions to results as soon as `/api/recommend` is ready, and the write-up fills in progressively per Block 6's design (or degrades to `writeupError` if it fails, e.g. the current Gemini quota block).
- **New `"error"` step, not in the original block plan**: if `/api/recommend` itself throws (network failure, 500, etc. -- distinct from a write-up failure, which is recoverable/degradable), shows a plain apology screen with a restart button rather than leaving the thinking bridge spinning forever or crashing on a null `recommendOutput`.
- `restart()` resets every piece of state and bumps `flowKey`, which is passed as `key={flowKey}` to `<QuestionnaireFlow>` -- forces a full remount so its internal answers/progress state doesn't leak into a fresh attempt (`QuestionnaireFlow` owns all its own state per Block 4, so unmount/remount is the only way to reset it from outside).
- A `!recommendOutput || !recommendationResultId` guard before the `results`/`detail`/`compare` branches returns `null` instead of using non-null assertions -- unreachable in practice (those steps are only ever entered after a successful `/api/recommend` response) but keeps the type-checker satisfied without `!` assertions.
- `web/app/layout.tsx` updated to `import "./globals.css"` (was previously unstyled -- Tailwind was configured in Block 0 but never actually loaded into the app until now).
- **`npm run typecheck` passed clean on the first run** across all 9 blocks -- real signal the data contracts (`QuestionnaireAnswers`, `RecommendOutput`, `WriteupOutput`, `ScoreResult`) were followed correctly throughout, not just written to compile.

---

## Block 10 — Browser verification (done)

Ran the full flow live via the Claude Browser tool against `npm run dev` (real Supabase data, real Gemini quota state -- nothing mocked). All of the following confirmed working, not just inspected in code:

- **Landing → questionnaire**: correct copy, no console errors.
- **Auto-advance**: single-select questions advance ~550ms after pick; sidebar ("What we know about you") live-updates with the correct summarized answer after each one.
- **Skip**: Q3 (fuel, optional) skip button works, shows "Skipped" in the settled-question row, correctly omitted from the sidebar.
- **Section transitions**: header label and in-flow dividers correctly switch "Your drives" → "Who it's for" → "What matters" at the right question boundaries.
- **multi2 (Q7)**: first pick registers without advancing; second pick completes the pair (`aria-pressed` confirmed correct on both chips after React commit) and advances -- verified the earlier "not registering" read was a synchronous-read timing artifact of the test script (reading DOM before React's commit), not a real bug, once re-checked with a delay.
- **Full 13-question run** (12 answered + 1 skipped) reaching the "Show my recommendations" submit button, with every settled answer correctly reflected in both the collapsed rows and the sidebar.
- **`/api/recommend` live call**: submit → thinking bridge (real cycling stage text, no console errors) → results screen with a real 3-car shortlist (Toyota Urban Cruiser Hyryder #1, Hyundai Venue #2, Hyundai Verna #3) -- consistent with the standing test-persona ranking verified earlier via curl, confirming the full browser→API→Supabase path works end to end, not just the API in isolation.
- **Graceful Gemini-quota degradation, confirmed live, not just by code inspection**: `/api/writeup` returned a real 502 (console showed it) because the Gemini free-tier quota is still `limit: 0` as of this test -- the results screen correctly fell back to the deterministic `top_contributors`-based reasons list and showed the "written summary isn't available right now" note, exactly as designed in Block 6. This is the actual current production-equivalent behavior, not a hypothetical.
- **Evidence drill-down** (`/api/car-detail`, the new Block 7 route): real per-facet breakdown rendered -- humanized facet names, correct verdict phrases, full confidence sentences (e.g. "High confidence · based on 11 independent reviews"), and genuine mixed-sentiment quotes shown together (e.g. Fit Finish Quality, Braking Performance both showed a positive and a critical quote side by side) -- matches the "preserve both sides of the evidence" precedent from the pipeline's own aggregation design.
- **Compare view**: real shared-facet table across the 3 shortlisted cars (14 rows, ranked by data coverage as designed), 6 locked "Not enough data yet" columns for `cars_skipped_no_review_data`, all populated from parallel live `/api/car-detail` calls.
- **Mobile (375px)**: sidebar confirmed `display: none`, drawer trigger confirmed visible; opened the drawer and confirmed exactly one "What we know about you" panel renders (the collapsed-question summary text is separately visible in the main flow, which is expected and not a duplicate) -- the specific sidebar/drawer duplication bug the original HTML prototype had (per CLAUDE.md) does **not** reproduce here.
- **Tablet (768px)**: same sidebar-hidden/drawer-visible split as mobile (correct -- design intent was "sidebar on desktop only").
- **No horizontal overflow** at 768px (`scrollWidth === clientWidth`).
- **Tooling note for future sessions**: the Claude Browser tool's `read_page`/`find` accessibility-tree cache went stale partway through this test (showed only 6 buttons on a page that actually had 12, confirmed via direct `document.querySelectorAll('button')`) -- not an app bug. When `read_page`/`find` seem to be missing visible elements, cross-check with `javascript_tool` DOM queries before assuming the app is broken. Also: reading DOM state in the *same* synchronous `javascript_tool` call as a `.click()` can read pre-commit React state -- wrap the read in `setTimeout`/`Promise` with a short delay when verifying a click's effect.
- **Not exercised in this pass** (reasonable to defer, not required for "does it work"): edit-in-place after the initial 13-question run (only tested edit affordance existing, not actually reopening and changing a settled answer); the header back-arrow's jump-to-edit; empty-shortlist state (would need answers that structurally exclude everything); the `"error"` step (would need a forced `/api/recommend` failure). None of these are new code paths beyond what's already been exercised elsewhere in this pass, so risk is low, but they're honestly unverified.

**Build complete.** All 11 blocks done. The real Next.js frontend is live-verified against real Supabase data and the actual current Gemini-quota-blocked backend state, and degrades exactly as designed rather than breaking.

## Post-build fix — Gemini write-up unblocked (Aug 8, same day)

User set up billing on the AI Studio "Car Dhoondo" project. Retrying `/api/writeup` cleared the `limit: 0` quota error but hit a new, unrelated one: `gemini-2.0-flash` returned a real 404, `"This model ... is no longer available"`. Checked the live `ListModels` API response directly (`curl .../v1beta/models?key=...`) rather than guessing a replacement -- confirmed `gemini-2.5-flash`/`gemini-2.5-flash-lite` are also blocked ("no longer available to new users", i.e. gated to older projects only), but `gemini-flash-latest` (an alias, not a pinned version) works.

- `web/lib/llm/writeup.ts`'s `DEFAULT_MODEL` changed from `"gemini-2.0-flash"` to `"gemini-flash-latest"` -- deliberately an alias rather than pinning e.g. `gemini-3.5-flash`, specifically so this doesn't go stale the same way again as Google's model lineup moves on.
- **Verified twice, not once**: first via a raw curl to `/api/writeup` (real 200, full JSON with grounded headline/narrative/quotes for all 5 ranked cars), then live in the browser via a fresh full 13-question run through the Claude Browser tool -- confirmed the real LLM prose (not the fallback) actually renders on the results screen. A stale 502 console log from the *previous* (pre-fix) browser session lingered in the console history after navigation; the rendered page content -- real narrative prose, not the fallback note -- is the actual ground truth that the fix works, not the console.
- This closes the last open item from both this log and CLAUDE.md's "Real Frontend Build" section -- `/api/writeup` now works end to end with no known blockers.

## Rate limiting added — no anti-abuse controls existed until now (Aug 9)

A live-site security check found the deployed API routes had zero rate limiting: `/api/writeup` calls Gemini per request (real cost per call), and `/api/recommend`/`/api/car-detail` were open to unlimited scripted enumeration, all with no auth or bot protection in front of them.

- Added `middleware.ts` -- a per-IP, per-route request cap over a 10-minute window (`/api/writeup`: 8, `/api/recommend`: 15, `/api/car-detail`: 40). In-memory `Map`-based rather than a Redis-backed one (no new external service needed at current traffic levels).
- **Known limitation, intentional**: resets on cold start and isn't shared across concurrent serverless instances, so this is a best-effort deterrent against casual scripted abuse, not a hard global guarantee. If traffic ever justifies it, swap the `Map` for `@upstash/ratelimit` or Vercel's Firewall rate limiting instead -- same limits, enforced globally.
- Verified against a real local `next dev` server first (8 requests through, 9th/10th got `429` with correct `Retry-After`/`X-RateLimit-*` headers), then re-verified the same way directly against the live production domain after deploying -- both matched.
- No keys/secrets were found exposed in this audit (client bundles scanned for key-shaped strings; came back clean) -- this was purely an availability/cost-abuse gap, not a data-exposure one.

## "Signal" design system redesign + real logo + SEO pass, deployed to production (Aug 22)

Applied the `cardhoondo-design-system` skill (District/CRED/Spotify-benchmarked palette, type, shape, motion spec) to the live site for the first time. Full narrative lives in the internal project's `CLAUDE.md` (not part of this public repo) -- summary here since this file tracks what's actually deployed:

- New fonts (Plus Jakarta Sans display / Be Vietnam Pro body / JetBrains Mono data, via `next/font/google`, self-hosted -- General Sans from the original skill spec isn't on Google Fonts so a close cousin was substituted), the previously-unused `--color-accent-gold` wired to CTAs, and a new charcoal "stage" dark-section token set.
- Landing page rebuilt from a single hero into a full multi-section marketing page: nav, hero, trust bar, How It Works, Why CarDhoondo, FAQ (with FAQPage JSON-LD), Contact, footer.
- Design language extended to the questionnaire flow (pill chips with tactile snap, display-font headings, gold primary CTA, brand icon in the sticky header) and the thinking-bridge screen (dark stage treatment, live-computed "Weighing N review factors" instead of static copy) so the product doesn't visually seam between screens.
- Real CarDhoondo logo recovered from this repo's own git history (`git show` on the pre-migration `logo.png`, deleted when this repo was replaced by the Next.js app -- see the "Replace static waitlist page" commit) and wired into the nav, hero, footer, browser favicon/apple-touch-icon, and Open Graph/Twitter card image, plus a `logo` field on the `Organization` JSON-LD.
- **Two real bugs found and fixed post-first-look**: (1) `.stage-glow`'s CSS used the `background` shorthand, which resets `background-color` on anything it's combined with -- silently made every dark "stage" section render as the pale body background instead, caught from a user screenshot. Fixed by switching to `background-image`. (2) A hand-authored hero SVG illustration (scattered chat-bubble/play-button icons converging on a cartoon car) read as "childish" per direct user feedback -- replaced with an abstract instrument-panel/radar visualization (scattered noise points and gauge ticks resolving into the real brand mark at the center) instead of literal cartoon icons.
- Verified live on `cardhoondo.com` post-deploy: dark section backgrounds, illustration, and logo all confirmed via computed-style checks against the actual production domain, not just the local build.

## Hero rebuilt around user-supplied photography, deployed (Aug 22, same day)

Went through two intermediate versions before landing on what actually shipped, both superseded same-session (no separate commits for them, to avoid documenting states that were never live): first an abstract "radar/signal" illustration (replacing an earlier hand-drawn one the user found "childish"), then a version that overlaid the real user-supplied hero photos with a duplicate HTML headline + dark scrim for legibility.

**Final, shipped version**: the user clarified the photos already have the full headline ("Asked chacha... Still confused which car to buy?") baked into the artwork itself, and gave a detailed spec -- don't duplicate that text in HTML, don't crop the compositions to fill a fixed box, use real `<picture>`-style breakpoint switching around 768px, keep the CTA off the photo rather than overlaid.

- Two `next/image` elements (desktop landscape / mobile portrait -- genuinely different compositions, not one image cropped) rendered at intrinsic aspect ratio (`width`/`height` + `h-auto w-full`, no `fill`/`object-cover`), swapped via `hidden md:block` / `md:hidden` at Tailwind's `md` (768px) breakpoint -- verified the actual rendered image dimensions match the source aspect ratio exactly at both breakpoints, confirming zero cropping.
- Alt text now carries the full headline message (`"Asked chacha. Asked colleagues. ... A couple stands on a coastal road as CarDhoondo highlights one clear, confidently recommended car."`) since it's no longer duplicated anywhere in the DOM -- this is the only accessible copy of that message for screen readers.
- CTA moved off the photo entirely into a dark "stage" band directly below the image (`Find My Car` + `13 questions · ~3 minutes · No signup required`, matching the user's exact requested copy) -- this also fully retires the contrast-verification problem from the two earlier versions, since there's no text sitting on top of photo pixels anymore.
- A small brand kicker (icon + "Built for car buyers in India") was added above the image in this pass, then removed one round later per direct user feedback pointing at exactly that element in a screenshot -- gone entirely now, image sits directly under the nav.
- Verified live on `cardhoondo.com` post-deploy (console clean, correct image active, no duplicated headline in the page text) before pushing here.

## Landing page redesign: Airbnb-referenced "anti-slop" pass + real motion, deployed (Sep 5-6)

Two `.claude/skills/` were added to the internal project this session (not part of this public repo): `taste-skill` (a third-party frontend "anti-slop" design skill -- brief inference, forced dial values for variance/motion/density, a long list of banned AI-tell patterns) and `design-md-airbnb` (a plain design-token reference extracted from Airbnb's real site -- colors, type scale, shape/shadow system). Both reviewed file-by-file before installing (plain markdown/YAML, no scripts) given they're third-party downloads. User asked to apply both to `LandingScreen.tsx`.

**Redesign, not a re-skin:**
- **Single light theme, page-wide.** The old page alternated light -> dark (Why CarDhoondo) -> light -> dark (Footer) three times -- exactly the "walked into a different website mid-scroll" tell the skill bans, and inconsistent with Airbnb's own real site (no dark mode on its public pages). Converted Why-CarDhoondo and the footer to light; the hero's dark band stays as the one deliberate exception, since it's a direct continuation of the photo's own legibility scrim, not a separate stylistic flip.
- **Fixed a real 3-equal-card violation** in the trust bar (three identical icon cards side by side is the specific pattern the skill calls out as the most common AI tell) -- replaced with an asymmetric layout: one real stat (`4,036`, the actual review-claim count from the data pipeline) beside a divided list of the three points.
- **New evidence-preview section** -- a real component preview (verdict badge, confidence sentence, quote), not a fake screenshot, built from the project's actual Kia Seltos `suspension_softness` claim data (0.818 score, 11 reviews, high confidence).
- Unified 6 different CTA labels down to one (`Find my car`), removed all eyebrow labels (was 4 across ~7 sections, over the skill's stated budget), and eliminated 20 em-dashes/en-dashes across the page copy and SEO metadata.
- Kept the hero photo, its crop math, and its exact ad-campaign headline copy untouched -- that's live Instagram creative, not something a design pass should silently rewrite.

**Then a second pass added real motion** (`motion` and `gsap` newly added to `package.json`), per a direct follow-up ("stop looking like an AI template, go berserk on animation"): floating "opinion cloud" chips over the hero photo (a literal dramatization of the headline's own "too many conflicting opinions" story, positioned to avoid both the headline text and the photo's documented crop-safe zone), magnetic cursor-pull CTAs, a count-up-on-scroll stat number, a 3D cursor-tilt on the evidence card, a real-cars marquee (16 actual catalogued car names), scroll-reveal lifts, and a GSAP sticky-stack for the "How it works" steps.

**Real bug in the sticky-stack, caught by the user live, fixed in two attempts:**
1. First implementation pinned each step until the *last* step arrived (not the next one) -- so by step 4, steps 1-3 were all still pinned on screen simultaneously, unreadable overlap. User caught this from actually scrolling the page.
2. First fix attempt (chaining each card's un-pin point to the next sibling instead of the last one) never actually activated any pin at all -- verified live that every card's computed `position` stayed `"relative"` through the whole scroll range.
3. Rebuilt with a more robust, standard pattern instead: one `ScrollTrigger` pins the whole container once; all 4 steps sit absolutely stacked on the same rect; opacity for each is a simple tent function (`max(0, 1 - |progress - stepIndex|)`) driven off one `onUpdate` callback, so each step peaks at exactly its own turn with no chained triggers to go wrong. Confirmed structurally (one pin-spacer, correctly sized to a 3-viewport-height runway) -- full live rAF-driven scroll verification was blocked this session by the Browser pane being backgrounded (which throttles `requestAnimationFrame`, the same mechanism GSAP's ScrollTrigger runs on), so the final crossfade feel should get a real look post-deploy.

Verified before deploying: clean `next build` (not just typecheck), and post-deploy against the live domain -- homepage 200, zero em-dashes in the served HTML, new section copy (`Real review claims`, `Chacha says diesel`) present, unrelated routes (`/questionnaire/intro`) unaffected.

## Second live trust stat: videos analyzed, animating alongside claims (Sep 16)

User asked for a second live number next to the existing claims count in the trust section -- "video counts analyzed" -- reasoning it's a real, independently-checkable trust signal (evidence comes from watched review videos, not just extracted claim lines), and wanted both numbers to count up as an animation, not appear static.

`review_claims.video_id` already carries this per claim (see `supabase/schema.sql`, not part of this public repo), including one legacy field reuse: the single manually-uploaded Team-BHP forum thread stores its thread id in the same `video_id` column (documented next to `post_id` in that table). A distinct count therefore needed to exclude `post_id is not null` rows to stay an honest "real videos" number, not videos-plus-one-forum-thread. PostgREST/supabase-js has no `COUNT(DISTINCT ...)` on the query builder, so added a small SQL function, `count_analyzed_videos()`, to the internal project's `supabase/schema.sql` and applied it to the live database via the existing `scripts/apply_schema.py` (idempotent, additive-only -- same low-risk pattern already used for the `respondents` table). Confirmed directly against the live DB before wiring the API: 558 distinct real video ids among 9,341 total claim rows across 81 cars.

- `app/api/stats/route.ts` now calls `supabase.rpc("count_analyzed_videos")` alongside the two existing `head: true` count queries and returns `{ claims, cars, videos }`. Still `dynamic = "force-dynamic"` with `Cache-Control: no-store` -- same "never stale, never cached" contract as the claims/cars counts.
- `components/LandingScreen.tsx` -- `SiteStats`/`FALLBACK_STATS`/`useLiveStats` extended with `videos` (fallback `558`, an exact snapshot at write time, same spirit as the original `4036` claims fallback: a floor shown briefly before the live fetch resolves, never the source of truth). `TrustAndStats`'s single "Case file no. 001" stat card became two side-by-side cards (`StatCard`, a small extracted component) inside a `sm:grid-cols-2` block: claims stays "Case file no. 001", the new videos count is "Case file no. 002" ("Review videos watched, start to finish"), both driven by the page's existing `CountUpNumber` (scroll-triggered, `prefers-reduced-motion`-aware) -- no new animation primitive needed, the existing one just got a second caller.
- Verified live via `npm run dev` in the Claude Browser tool, not just typechecked: `/api/stats` returned the real `{"claims":9341,"cars":81,"videos":558}` from production Supabase; a screenshot mid-scroll caught the new card's count-up actively in flight (184 -> 558, not a static snap); both cards render correctly side by side on desktop and stacked with no overflow at 375px mobile width. `npm run typecheck` and a full `npm run build` both clean.

## Evidence preview: added a real negative example alongside the positive one (Sep 16, same day)

Feedback: the "This is what evidence-backed actually looks like" section (`EvidencePreview`) only ever showed a positive example (Kia Seltos ride quality, `+0.818`, 11 reviews) -- one-sided, and not actually proof the system surfaces real flaws, not just flattering ones.

Searched every car's aggregated claims (`data/claims/*_aggregated.json`, not part of this public repo) for a real, well-corroborated negative facet to match the positive example's rigor (high confidence, double-digit claim count, not a 1-2-claim outlier) -- landed on **Tata Sierra, `fit_finish_quality`: -0.778 score, 17 claims, high confidence**, sourced from a real Autocar India expert review (`mFJgqAwZoPA`). Picked the single cleanest quotable sentence from that facet's evidence list (a steering-wheel-alignment complaint) over a couple of alternatives that either code-switched into Hindi or referenced the Sierra EV in a way that would've read oddly under a plain "Tata Sierra" label -- confirmed the exact quote text, `car_id`, `theme`/`facet`, and `source_type: expert` directly against the raw per-video claim file before using it, not just trusting the aggregated summary.

- Extracted the shared card markup into `EvidenceCardExample` (car, facet label, verdict, sentiment, confidence line, quote, stagger delay) so the positive and negative cards are the same component rendered twice, not two near-duplicate blocks to keep in sync by hand.
- Negative cards get a red circular "X" badge (reusing the existing `X` icon already imported for the FAQ chevrons) in place of the positive card's checkmark `VerdictStamp`, plus the page's existing `negative`/`negative-bg` color tokens (already used elsewhere, e.g. the "usual way" comparison card) for the dot, quote-box background, and quote-mark icon -- no new tokens added.
- Right column went from one card to a `flex-col gap-6` stack of two (positive first, negative second at `delay=0.1` so it settles just after), and the section's grid ratio widened slightly (`1fr/1fr` -> `0.85fr/1.15fr`) to give the taller stack room; intro copy updated to say the evidence includes "a car's real flaws, stated as plainly as its strengths -- not a mystery score, and not just the flattering half."
- Verified live via `npm run dev` in the Claude Browser tool: both cards render with the real quote text and correct verdict/confidence copy, no horizontal overflow at 1440px or 375px (`scrollWidth === clientWidth` at both), and a mobile screenshot confirms clean stacking with the red X badge clear of the outer card edge. `npm run typecheck` and a full `npm run build` (run only after stopping the dev server, per the earlier `.next`-corruption lesson in this log) both clean.

## Legal pages + recorded consent + on-road price tool released (Sep 26, 2026)

- **New `/privacy` and `/terms` pages.** Text lives in `content/legal/privacy.md` and `terms.md` (plain Markdown, rendered by `components/LegalPage.tsx` with `marked`); linked from the landing footer and listed in the sitemap.
- **Consent notice + recorded consent.** `components/ConsentNotice.tsx` sits above the button on the questionnaire intro ("Agree and continue") and the on-road price form ("Agree and check on-road price"). `/api/recommend` and `/api/quotation` reject contact details without a recognised notice version (`lib/consent.ts`) and write a `consent_records` row (server clock, unique per respondent/version/source). Table added in `supabase/schema.sql` in the main project.
- **Landing FAQ** reworded: name, pincode and phone are required, with the reasons.
- **On-road price tool released** (`/quotation`, `/api/quotation`, `/api/city-lookup`, `lib/pricing/*`) -- it was already built but not yet live. Both APIs now rate-limited in `middleware.ts` (60 / 40 per 10 min per IP).
- Deployed via `vercel --prod` from the working copy; verified live: pages 200, `/api/recommend` without consent returns 400, intro notice renders.

## Cookie consent banner + one-line consent notice (Sep 26, 2026)

- **Cookie banner** (`components/CookieBanner.tsx`, `lib/cookieConsent.ts`): Google Analytics is no longer loaded from `app/layout.tsx`. It loads only after "Accept analytics"; "Reject" (or no choice) means nothing loads and any existing `_ga*` cookies are deleted. `lib/analytics.ts` `trackEvent` is a no-op without consent so events are never queued and replayed later. "Cookie settings" link in the landing footer and the legal pages reopens the banner. Choice stored in localStorage (`cardhoondo_cookie_choice_v1`).
- **Consent notice collapsed** to one line with a "Details" expander (`components/ConsentNotice.tsx`); notice version bumped to `2026-09-26.v2` (v1 still accepted for sessions in flight).
- Privacy policy bumped to v1.1 (section 8 describes the banner); legal pages get heading anchors for deep links.
- Verified live: no analytics in server HTML, banner shows before a choice, Accept loads gtag, Reject clears cookies and persists across pages.

## Google sign-in + saved searches built, shipped switched OFF (Sep 27, 2026)

- **Feature switch**: `NEXT_PUBLIC_AUTH_ENABLED=1` (unset/0 = off). Off: every new route 404s, no sign-in UI renders, legal pages keep no-login wording. Verified live on cardhoondo.com: `/api/me` -> `{"authenticated":false,"enabled":false}`.
- **Backend**: server-only `@supabase/ssr` (httpOnly cookies), `/auth/google` + `/auth/callback` (PKCE), `/api/me`, `/api/auth/signout`, `/api/saved-searches` (+`/claim`, `/[id]`, `/[id]/open`), `/api/account/delete`. Claim proof is a hashed `claim_token` returned once by `/api/recommend`; atomic `claim_saved_search()` and `purge_user_data()` DB functions; RLS on `saved_searches` with column-level grants.
- **UI**: `AuthSheet` (Google), `AccountMenu` in the nav, `WelcomeBackStrip` + `SavedSearchCard` on the landing page, `SaveSearchPrompt` and `SavedSearchBanner` on results (shared `ResultsFlow`), `/saved/[id]`, `/account` (sign out, delete account).
- **Persona**: deterministic `lib/persona/derivePersona.ts` (e.g. "The Safety-first City Family"), tested against the design spec's worked examples.
- **Rate limits**: middleware groups for the new routes. `robots.ts` disallows `/account`, `/saved/`, `/auth/`.
- Tested: 25-check backend suite (`scripts/auth_backend_smoke.mjs`) incl. attack cases; UI verified in browser (save, reopen with diff banner, rename, delete, account delete, sheet on phone); sheet is portaled to `<body>` because the nav's backdrop-blur traps `position: fixed`.
- Switch-on steps: `docs/login_enable_checklist.md` in the main project.

## Google sign-in switched ON (Sep 26, 2026)

- Google Cloud OAuth client + consent screen created (production, basic scopes only), Supabase Google provider enabled, redirect URLs allow-listed.
- Vercel production env: added `NEXT_PUBLIC_AUTH_ENABLED=1` and `SITE_URL=https://cardhoondo.com`; redeployed.
- Legal login wording effective date set to 26 September 2026 (privacy v1.2, terms v1.1).
- Verified live: `/api/me` -> enabled:true; `/auth/google` -> Supabase -> accounts.google.com with our client id and correct redirect_uri; PKCE cookies are Secure/HttpOnly/10-minute; policy pages show the login versions.

## Google sign-in switched back OFF; Search Console verification tag added (Sep 26, 2026)

- Google's sign-in page showed Supabase's raw address (`...supabase.co`) instead of "CarDhoondo", which would hurt trust, so `NEXT_PUBLIC_AUTH_ENABLED` was removed from Vercel production and redeployed (`/api/me` -> `enabled:false`, new routes 404). Code unchanged.
- Fix in progress: Google brand verification. Added the Search Console `google-site-verification` meta tag via `metadata.verification.google` in `app/layout.tsx`; next: verify in Search Console, upload logo + submit in Google Auth Platform > Branding, then re-enable.

## Google sign-in switched back ON after branding verification (Sep 26, 2026)

- Google approved and published the app branding; Google's sign-in page heading now reads "to continue to CarDhoondo" (verified by fetching Google's page).
- `NEXT_PUBLIC_AUTH_ENABLED=1` re-added to Vercel production and redeployed; `/api/me` -> `enabled:true`, `/auth/google` redirects, privacy v1.2 / terms v1.1 shown, consent still enforced.

## Sign-in completed analytics event + login report script (Sep 26, 2026)

- New GA4 event `auth_success` fires once after a Google round trip (flag `cardhoondo_auth_pending` in sessionStorage, set by `AuthSheet`, consumed in `lib/auth/useMe.ts`); listed in the privacy policy's storage table. Consent-gated like all analytics.
- `scripts/login_stats.mjs` (run from `web/`): accounts, saved searches, and the save rate, read from the real database so it includes visitors who declined analytics cookies.

## Sign-in failed when started on www.cardhoondo.com; www now redirects to the apex (Sep 26, 2026)

- **Bug (from a real user):** starting Google sign-in on `www.cardhoondo.com` set the short-lived PKCE cookie on the `www` host, but Google returned to `https://cardhoondo.com` (Site URL), a different host, so the cookie was missing: Vercel logs showed `google sign-in exchange failed: PKCE code verifier not found`, and the user saw the "link expired or already used" page. Attempts started on the apex worked.
- **Fix:** permanent (308) redirect from `www.cardhoondo.com/*` to `https://cardhoondo.com/*` in `next.config.mjs` (also removes the duplicate-content copy of the site). `/auth/callback` now maps the verifier error to a clearer `browser` message on `/auth/error`.
- Verified live: `www` home, `/auth/google` and `/privacy` all return 308 to the apex.
- Debugging tip: `vercel logs --environment production --since 3h --query "auth"` shows the real server-side reason for auth failures.

## Recommendations only saw ~29 of 81 cars; fetch now paginated (Sep 26, 2026)

- **Bug:** Supabase caps every response at 1,000 rows. `fetchRecommendationData` read `variants` (1,367 rows) and `facet_scores` (3,102 rows) with one plain select each, so the engine silently saw only the first 1,000 of each by insertion order: 29 cars with review data and none of the alphabetical tail (Skoda Slavia, VW Virtus, most Maruti/Kia/Mahindra/Tata/Toyota). Found when asked why Slavia and Virtus never appear.
- **Fix:** `fetchAllRows` pages 1,000 at a time ordered by `id`. Engine now sees 81 cars / 1,367 variants; a 10-20L petrol test search ranks 41 cars (was ~12) and includes both Slavia and Virtus.
- Verified on cardhoondo.com with one anonymous test search (its two rows deleted afterwards). Only this file was synced to git; other drift in `web/` (auth config, consent, quote, pricing) belongs to another session.

## Dealer quote check replaces the on-road price lookup (Sep 26, 2026)

- **Why:** an on-road price lookup is available on every car site. The useful thing nobody does is take the quote a dealer *already gave you* and say where it can be trimmed. `/quotation` is now that.
- **Flow:** car and variant, then city or pincode, then paste the quote text (or type lines), then name/phone and the consent notice. The pasted text is read into editable lines with an auto-detected type per line (`lib/quote/parseQuoteText.ts`, `categorize.ts`); the person fixes anything misread before analysis. Photos and PDFs are deliberately not accepted (they carry name, phone, address) and nothing entered is sent to any AI.
- **Analysis (`lib/quote/analyze.ts`, deterministic):** compares ex-showroom, road tax and insurance with our real per-city prices (`city_on_road_prices`, from `scripts/city_price_scraper.py`; a state-level estimate with looser thresholds when a car/city isn't scraped yet), flags dealer charges, coatings, finance fees, accessories (escalated if labelled "mandatory"), extended warranty, service packages, roadside assistance, FASTag, TCS on sub-₹10 lakh cars, and lines that don't add up to the quote's own total. Output: "worth challenging" and "optional extras" rupee totals, a card per finding with the exact question to ask, and one copy/WhatsApp message with all the asks (no personal details in it).
- **API/DB:** new `POST /api/quote-analysis` (rate limit 15/10 min); `/api/quotation` is now GET-only (pickers). New table `quote_analyses`; `consent_records.source` allows `quote_analysis`. The old price POST, `QuotationFlow.tsx` and `lib/pricing/advice.ts` are removed; `quotation_leads` keeps its historical rows.
- **Legal:** consent notice v3 (`2026-09-26.v3`, v1/v2 still accepted) now covers the quote check; Privacy Policy 1.3 / 1.2 and Terms 1.2 / 1.1 updated (quote data row, AI never sees quotes, 12-month retention, "not a quotation / not advice"). `LEGAL_VERSIONS` bumped.
- **Also:** nav label "Check my quote", results/evidence CTAs "Got a dealer quote? See where you can save", sitemap entry, cross-link from the dealer-tricks guide, `scripts/quote.test.ts`.
- Verified live on cardhoondo.com: `/quotation` 200, validation 400s, one real analysis (Creta King Turbo DCT, Mumbai) returned findings and its test rows were deleted. Also carries the paginated `fetchRecommendationData` that another session fixed in `web/`.

## Signed-in users confirm their details instead of retyping (Sep 27, 2026)

- **Why:** a signed-in person starting a second search was asked for name, pincode and phone all over again, which is friction for no reason: we already hold them from their saved search.
- **What:** new `GET /api/me/contact` (owner only; reads the latest saved search with the user's own client, then its respondent) returns `{contact}` or `{contact:null}`. The intro page fetches it when signed in and `IntroStep` shows "Welcome back — same details?" with the name, pincode and masked phone, a "Change details" link that opens the prefilled form, and the same consent notice + "Agree and continue" button (consent is still recorded each time). Anonymous visitors and signed-in people with no saved search see the normal form. Kept off `/api/me` so the landing page never receives a phone number; same rate-limit family as `/api/me`.
- Files: `app/api/me/contact/route.ts`, `components/IntroStep.tsx`, `app/questionnaire/intro/page.tsx`, `middleware.ts`.
- Verified: typecheck; anonymous endpoint returns `{contact:null}` on cardhoondo.com and the intro page is 200; confirm card, Agree payload (saved values + current consent version) and Change details checked locally with a throwaway page (deleted). Google sign-in can't be automated, so the full signed-in path was not exercised end to end.
- Not synced: `lib/questions.ts` differs between `web/` and this checkout; that belongs to another session.

## Fuel question: hybrids are found under Petrol (Sep 27, 2026)

- **Why:** the fuel question has no Hybrid option (only ~5 models have a strong hybrid, and the catalog lists every hybrid variant as fuel "Petrol"), so someone wanting a hybrid had no signal about what to tick.
- **What:** the Petrol option now reads "Petrol (includes hybrid)", the question's explainer says "Want a hybrid? Choose Petrol", and the confirmation line says hybrids are included. Text only, in `lib/questions.ts`; no scoring or filter change.
- Verified: typecheck; new text found in the live `/questionnaire/core-requirements` JS on cardhoondo.com. Not walked through in the UI (the intro step writes a real lead).
- Not done: a "Hybrid" label on hybrid variants in results, and a city-commute ranking nudge for strong hybrids.

## 2026-09-27
- Campaign attribution: utm_* params captured on landing (lib/utm.ts, GAPageTracker), sent with /api/recommend and stored (sanitised) so ad signups can be traced to their creative.

## SEO: public car pages, guide author/dates, breadcrumbs, headings, favicon (Sep 27, 2026)

- **Car pages:** `/cars` index and `/cars/<slug>` for 20 high-selling cars that also hold 100+ review claims (list in `lib/cars/featured.ts`; Hyundai Creta and Tata Nexon are under the claims bar). Built only from existing database rows (`cars`, `powertrains`, `facet_scores`, `review_claims`), no AI text. Verdict sections need 5+ claims per topic, ratings list 3+; quotes that name a rival car or come from another car's video are left out; each quote links to its source video. Page has BreadcrumbList, FAQPage and WebPage structured data. All in the sitemap with real last-updated dates.
- **Guides:** byline "By Aakash Tayal", published/updated dates (from git history: 23 Aug 2026; dealer-tricks updated 26 Sep 2026), Article structured data with Person author, publisher logo and image, plus breadcrumbs on guides, guides index, quotation and car pages.
- **Headings:** guide subheadings reworded around what people search; home H1 now "...in India?" and four home H2s reworded; `/quotation` is now a server page with crawlable H1 and explanatory sections (before, it rendered only in the browser).
- **Sitemap:** dropped the fake "modified now" on every URL; only real dates are listed. **Favicon:** `app/favicon.ico` generated from `icon.png` (16/32/48 px).
- Verified: typecheck; all 20 car pages, index, quotation, guides, sitemap (30 URLs), favicon and a 404 for non-featured cars checked on cardhoondo.com; mobile width has no horizontal scroll.

## Intro (name/pincode/phone + consent) moved from first step to last (Sep 30, 2026)

- **Why:** founder direction — asking for contact details before any question was the highest-friction point in the flow; the intro step is now the 4th/last step, right before `/results`, so it comes after someone's already invested in the 11 questions.
- **What:** `/questionnaire/core-requirements` is now the entry point (step 1 of 4; every "Find my car" CTA site-wide now links here instead of `/questionnaire/intro`). `everyday-driving` (2) and `what-matters` (3) unchanged in content, just renumbered; `what-matters` now hands off to `/questionnaire/intro` (with a transition message) instead of straight to `/results`. `/questionnaire/intro` is now step 4: gates on `isSectionComplete("what_matters", ...)` (redirecting back into the flow, which cascades further back itself if an earlier section is incomplete too) instead of being the flow's own entry point, and its "Agree and continue" now hands off to `/results`. `ResultsFlow`'s fresh-submit gate checks the question sections complete first, then intro/consent, redirecting to the right step either way. `StepProgress` labels reordered to match. No scoring, consent-notice-version, or database change — same fields, same consent copy, just later in the sequence.
- Verified: typecheck; full click-through in the browser (seeded sessionStorage + real UI) confirms core-requirements → everyday-driving → what-matters → intro → /results with a real recommendation returned, and that clearing session state and landing on `/questionnaire/intro` directly cascades back to `/questionnaire/core-requirements`. Confirmed live on cardhoondo.com: landing page CTA opens `/questionnaire/core-requirements` as step 1 of 4, "Your info" shows as step 4.

## 2026-10-01 — GA4 events were never sent (fixed)
- `lib/analytics.ts` pushed `["event", name, params]` arrays to dataLayer; gtag.js ignores plain arrays (only `arguments` objects count), so no page_view or custom event reached GA4 since the consent-gated loader shipped. Now pushes an `arguments` object and calls `loadAnalytics()` first so js/config always precede events.
- Verified on cardhoondo.com: after Accept, `/g/collect` carries page_view (with UTM-tagged `dl`), cta_click, user_engagement. UTM → `questionnaire_responses.utm` confirmed working (real Instagram bio row, 30 Sep).

## 2026-10-03 — Google Analytics on by default (opt-out)

- Founder's decision: the opt-in cookie banner meant almost no Instagram ad visitor pressed Accept, so GA showed ~0 visits while Meta billed clicks (~Rs 3.2/click). GA now loads on every visit; the banner no longer pops up.
- Visitors can turn analytics off from "Cookie settings" in the footer ("Turn off"); a "denied" choice, including old Rejects, is still honoured and clears `_ga*` cookies.
- Privacy policy bumped to v1.4 (sign-in) / v1.3 (no sign-in), effective 3 Oct 2026; sections 3, 6 and 8 reworded to match.
- Verified on cardhoondo.com: fresh visitor -> no banner, gtag loads, page_view reaches /g/collect; after "Turn off" nothing loads.

## 2026-10-03 — Deliberate variant choice on the shortlist

- Bug seen in a real ad user's results: "Features and tech" priority got the base Brezza LXi. Cause: review claims are per model/powertrain, so all trims of one powertrain tie on score and dedupe kept whichever variant was listed first (usually the base trim).
- `lib/scoring/recommend.ts`: tied variants (within 1e-6) are now chosen by `pickVariantAmongTies()` using spec-sheet feature counts: Features priority -> best-equipped in budget; Safety priority -> most Safety+ADAS features; otherwise -> cheapest variant with >= 80% of the best tied variant's features ("sweet spot", avoids both base trim and top-trim upsell). Python twin `scripts/recommend.py` not changed yet.
- Replayed both real 2 Oct searches: search 2 now Brezza VXi Turbo / Baleno Zeta / Exter HX4 CNG (was LXi / Delta / HX2 CNG). Verified on production with an anonymous request (test rows deleted).
- Checked the "same price" suspicion: Baleno Delta and Exter HX2 CNG both have ex-showroom Rs 6,99,900 in Delhi, so identical on-road Rs 7,92,206 is genuine, not a bug.

## 2026-10-03 — Results priced for the buyer's city

- `/api/recommend` (and saved-search reopen, via the respondent's pincode) now price every variant for the buyer's city before ranking: pincode -> city (`lib/pricing/resolvePincode.ts`, shared with `/api/city-lookup`; failed lookups are no longer cached as New Delhi) -> `city_on_road_prices` for that city (`lib/data/fetchCityPrices.ts`, paged) -> scraped price, else `estimateOnRoadPrice`, else Delhi. Fetched in parallel with the main data. The budget filter uses the local price too.
- Candidates carry `price_city` / `price_basis`; results, compare and car detail show "₹X on-road in <City>" (+ "(estimated)"). Older saved results show the bare price.
- Verified on production: Indore pincode 452001 -> Indore prices (Syros EV HTK ₹14.77L vs ₹14.27L Delhi); no pincode -> "in New Delhi". Test rows deleted.
- Note: the separate Vercel project `cardhoondo-deploy` (auto-builds from this repo's pushes) has failed every build since ~27 Sep because it has no Supabase env vars; it serves nothing. cardhoondo.com is the `cardhoondo` project, deployed by CLI.

## 2026-10-03 — Intro form drop-off signals (GA)

- Why: the Instagram boost sent ~197 visitors and got 2 searches; need to tell whether people quit at the name/pincode/phone screen and whether they quit without trying or after the form rejected them.
- `components/IntroStep.tsx`: `intro_field_start` (once per field per visit: name/pincode/phone) on focus, and `intro_blocked` with the invalid field names when "Agree and continue" is pressed on an invalid form. Field names only, never values.
- Deployed from this checkout with only this file changed (another session had unshipped work in `Claude/web`). Verified on cardhoondo.com: page JS contains the events; in the browser, `intro_blocked` (name,pincode,phone) and `intro_field_start` (phone, pincode; no repeat) land in dataLayer and `/g/collect` fires.

## 2026-10-04 — Landing hero visible before JavaScript

GA for 3 Oct (first full day with GA on every visit): ~102 visitors, 90% Instagram's Android in-app browser, only 1 pressed "Find my car". The server HTML had the hero headline, pitch line and CTA at `opacity:0` (framer-motion reveal), so on slow in-app browsers visitors saw a near-black screen until JS hydrated. `components/LandingScreen.tsx`: hero `StaggerHeading` gets `instant`, the pitch `<p>` and CTA row are plain elements. Opinion chips and the car reveal still animate. Verified on cardhoondo.com: h1/CTA present and visible in server HTML.

## 2026-10-04 — Car review pages for every car with enough data; SEO titles/descriptions

- `/cars/<slug>` is no longer a hand-picked list of 20. `lib/cars/featured.ts` `isPublishable()` decides from the data: >= 60 claims, >= 5 distinct source reviews, >= 8 rated areas (facets with 3+ claims), >= 3 facets in the likes/falls-short sections. `fetchCarPageData` returns null below that, so a listed car always renders. 69 of 81 catalogued cars now have pages. Excluded (thin data): honda_amaze, hyundai_aura, kia_carens, mahindra_bolero, mahindra_bolero_neo, mahindra_bolero_neo_plus, maruti_swift, tata_harrier_ev, tata_punch, tata_tigor, toyota_innova_crysta, toyota_innova_hycross. They appear on their own after more reviews are extracted (daily revalidation; `dynamicParams = true`, slugs checked against the cached published list so junk slugs 404 without a DB query).
- Caching: `fetchCarPageData` (per car) and `fetchFeaturedCarSummaries` (published list) are `unstable_cache`d for 24 h (tag `car-pages`), so the catalogue scan runs once a day, not per request. Sitemap, `/cars` index (now with brand jump links, fuel and review count per card) and "more car reviews" (2 same-brand + nearest-price rivals) all use the list; sitemap lastmod = scores' generated_at.
- New `lib/seo.ts` `pageMetadata()`: every page sets its own title (absolute, <= 60 chars), description (<= 155), canonical, og:title/description/url/image and twitter:title/description. Fixes guides/quotation/privacy/terms inheriting the homepage's og/twitter text. Car titles: "<Car> Review: Owner & Expert Verdict | CarDhoondo", falling back to "<Car> Review: What Owners Say [| CarDhoondo]" (`lib/cars/seo.ts`). Shorter guide/quotation titles and descriptions; on-page headlines unchanged.
- Verified on cardhoondo.com: 69 car URLs in sitemap and on /cars, new pages 200 with own title/description/canonical/og, /cars/maruti-swift and junk slugs 404.

## 2026-10-04 — Installable app (PWA) + Android test app link

- `app/manifest.ts`: web app manifest (name "CarDhoondo: Which Car to Buy", dark theme, icons, shortcuts "Find my car" and "Check a dealer quote", start URL `/?source=app`).
- `app/layout.tsx`: `appleWebApp` metadata so iPhones open it full-screen from the home screen.
- `public/app-icon-192.png`, `app-icon-512.png`, `app-icon-maskable-512.png`: existing logo on a cream tile.
- `public/.well-known/assetlinks.json`: Digital Asset Links for Android package `com.cardhoondo.app` (Bubblewrap/TWA build in `Claude/android-app`, kept out of git because it holds the signing key). If the signing key ever changes, update the SHA-256 here or the Android app shows a URL bar.
- Verified on cardhoondo.com: manifest, icons and assetlinks return 200; APK signature matches the fingerprint.

## 2026-10-04 — Discontinued cars (on_sale flag)
- New column `cars.on_sale` (default true; set false for tata_tigor and mahindra_marazzo, which CarDekho lists as discontinued). Source of truth: `"on_sale": false` in `scripts/catalog_models.json` (working copy), written by `import_to_supabase.py`.
- Recommendations (`fetchRecommendationData`) and the dealer quote check (`fetchQuotationData`) skip off-sale cars. Python `recommend.py` mirrors this.
- Review pages stay up for off-sale cars (used-car searches) with a "no longer sold new" notice and "last cost" price wording.
- Verified: 79 recommendable cars locally; /cars/mahindra-marazzo shows the notice on production; /cars/kia-seltos does not.

## 2026-10-04 — Phone menu (all features reachable from the top bar)

- New `components/MobileMenu.tsx`: a menu button shown below `sm` in every top bar (landing, quote check, car reviews, guides, legal pages). Lists Find my car, Check a dealer quote, Car reviews, Buying guides, Why CarDhoondo, FAQ. Before this, phones (and the Android app) had no header route to the quote check, reviews or guides.
- Landing: the top-bar "Find my car" button is hidden on phones (the hero CTA sits just below and the menu leads with it). Other headers: tighter phone padding (px-4, button px-4 / px-3 under 360px).
- Verified geometry at 320/360/390 px: no overlap, no horizontal scroll; desktop nav unchanged.
- Note: this production deploy also carried another session's uncommitted `lib/data/fetchCarPage.ts` change (per-facet quotes, cache keys v2); not included in this commit.

## 2026-10-04 (later) — Car comparison pages (/compare)
- New `/compare` index and `/compare/<a>-vs-<b>` pages for 36 hand-picked rival pairs (`lib/cars/comparisons.ts`). A pair is published only when both cars have a review page, are on sale and share 5+ rated areas (`lib/data/fetchComparisons.ts`); 35 live today (Curvv vs Creta held back: 4 shared areas).
- Content is assembled from facet scores and review quotes only, no AI text: summary of where each car does better (score gap of 0.3 or more), price line, key facts table, area-by-area table, "which to pick" line, FAQ + WebPage + Breadcrumb JSON-LD.
- Car review pages now carry per-area quotes in `facets` (cache keys bumped to v2) and a "Compare the <model>" block; /cars links popular comparisons; sitemap lists /compare and every comparison.
- Verified on production: titles, 404 for unpublished pairs, 35 comparison URLs in the sitemap, no horizontal scroll at 375px.

## 2026-10-04: App-style phone shell

- Bottom tab bar on phones (Home, Reviews, raised centre "Find my car", Quote, Guides); hidden inside the questionnaire/results flow and on desktop (`components/BottomTabBar.tsx`, rendered in `app/layout.tsx`).
- Phone home is now an app dashboard (`components/AppHome.tsx`): big animated Find my car card, trust pills, four colour-coded feature tiles, swipeable most-reviewed cars and rival comparison chips. Desktop keeps the cinematic hero.
- `app/page.tsx` is now a server page (ISR, daily) that loads real car summaries for the home rows; client logic moved to `components/HomePageClient.tsx`.
- Guide/quote nav hides its "Find my car" pill on phones (the tab bar has it).

## 2026-10-04: Night-drive photo on the home Find my car card

- Replaced the hand-drawn SVG car with a photoreal night-highway SUV (unbadged, made in ChatGPT; `public/home-suv-night.webp` 41 KB + `.jpg` fallback), animated with CSS only: slow push-in, breathing headlights, light streaks on the road. Respects reduced motion.

## 2026-10-04: Night-drive scene on desktop and tablet

- `components/NightDriveScene.tsx`: shared animated photo scene; a 3:2 frame covers any box (container query units) so headlight glows stay on the lamps at every size.
- Hero: from 1024px the scene fills the hero behind the text (left gradient); 640-1023px shows it as a 16:9 panel under the text; phones keep the card. Glass chip with live review-point count. Old SVG EvidenceCar removed.
- Top nav links now show from 1024px (they collided on tablets); the menu button covers tablets on every page. Nav "Find my car" pill hidden on phones on guides, legal and quote pages (tab bar has it).

## 2026-10-04: Buying journey, with test drive / delivery / service tools as "Coming soon"

- `lib/journey.ts`: one definition of the 4 stages (Exploring, Negotiating, Taking delivery, Owning) and the tool for each. Live: Find my car (hero), Dealer quote check. Coming soon (shown, not linked): Test drive checklist, Delivery inspection checklist, Service bill check.
- Desktop home: new "From the first search to the first service" section right after the hero. Phone home: "With you at every step" timeline replaces the "More ways we help" tiles (quote check moved into it); reviews/compare/guides stay as "Research on your own" tiles. Phone menu lists the coming-soon tools.
- `components/JourneyNextSteps.tsx`: "What's next on your car journey" strip at the end of results and of the quote check result.
- Fonts self-hosted (`app/fonts`, `next/font/local`): `next/font/google` began failing Vercel builds ("Cannot read properties of null (reading '1')" in the Google loader) though the same setup built 45 minutes earlier.

## 2026-10-04: Journey trimmed to three stages

- Removed the "Owning" stage and the service bill check (founder not aligned with that use case). Journey now ends at taking delivery; desktop section is 3 columns; copy says "to the keys in your hand".

## 2026-10-04: Data-only redeploy for four under-5-lakh cars

- No code changes. Redeployed so the build picks up new review data: Tata Tiago, Maruti Wagon R, Alto K10 and Celerio (catalog, 25-city prices, 467 extracted claims) now clear isPublishable() and have /cars pages. Verified all four return 200 on cardhoondo.com.

## 2026-10-24: "Show next best" on result cards

- Each result card has a "Show next best" button. It hides that car from the search and the next best car by score takes its place; a box above the cards lists swapped-out cars with "Bring back". A hint line above the cards explains the button for phone users.
- `POST /api/recommend/hide` stores the car in the response's `answers.q_hidden_cars` (hard veto in `recommend.ts`, never asked as a question), re-runs scoring, updates the same result row (write-up cleared and re-requested) and any saved search's `top_cars`. Works for fresh results and reopened saved searches; survives a page reload.
- Rate limits: new `recommend-hide` group (20 per 10 min); `/api/writeup` raised from 8 to 15 since each swap asks for a new summary. GA events `car_hidden` / `car_unhidden`.
- Verified on cardhoondo.com: hide, bring back, and the page swap (Brezza out, Kylaq in).

## 2026-10-24 — Seating question asks headcount; back-seat room weighted for three in the back

- Real feedback: two visitors with parents/adults in the back were shown sub-4m cars ("Was expecting cars with best room for 3 people in second row").
- `q_seating` is now "How many people usually travel in the car, including you?" (1-2 / 3-4 / 5, three in the back / 6-7). Old answers (4/5 seater, 7 seater, Either works) score exactly as before.
- "5 people": `rear_legroom_kneeroom` x2.5 (was ~2% of the score), soft wheelbase check below 2650 mm (floor 0.55) because rear-space reviews are segment-relative, parking-length penalty halved, 5+ seat filter. "3-4": rear legroom x1.3. "6-7": third row x2.0, 6 or 7 seats.
- Write-up prompt gets a back-seat line per car so it never calls a tight rear seat roomy.
- Verified: typecheck, persona tests, simulated real answers (Tester: Sonet/Kylaq/Duster -> Duster/Basalt/Kushaq), question checked live on cardhoondo.com at desktop and 375px.

## 24 Oct 2026 — Share your shortlist as a link
- "Share" button on the results page (`ShareResultsButton`): `POST /api/share` freezes the current shortlist (cars, prices, headline, likes/watch-outs with scores, persona, budget, an 8-row rating grid on the facets the person's answers weight most) into `shared_results` (new table, service role only, 12-char random token) and opens the phone share sheet; desktop copies the link and offers WhatsApp.
- Public page `/r/<token>`: podium of the cars, budget strip, colour rating grid (faded when under 3 reviews), praise-vs-complaints bars and a real quote per car, "Find my car" CTA tagged `utm_source=shared_link`. noindex, disallowed in robots, 404 for unknown tokens. Never contains name, phone or pincode; the result id (which also authorises "Show next best") is never in the link.
- Privacy policy v1.5/v1.4: "Sharing your shortlist" paragraph. Rate limit 20 per 10 min.
- Verified: typecheck, link created and page rendered on cardhoondo.com, bad token 404, robots, privacy text live, 375px width fits; test rows deleted.

## 9 Nov 2026 — IndexNow for Bing (AI search visibility)
- Site added to Bing Webmaster Tools (imported from Google Search Console) because ChatGPT search leans on Bing's index.
- IndexNow key file `public/189804c40187bc5b4b725c58687ab691.txt` (must stay deployed) and `scripts/indexnow_ping.mjs`: with no arguments it submits every URL in the live sitemap; with paths it submits just those. Run it after any deploy that adds or changes public pages.
- Verified: key file served on cardhoondo.com, all 123 sitemap URLs submitted, HTTP 202 Accepted.

## 9 Nov 2026 — First AI-question guide: best car under ₹10 lakh for a family of 4
- `/guides/best-car-under-10-lakh-family-of-4`: written for how people ask ChatGPT/Perplexity. Opens with a "Short answer" box, then 5 cars, each with on-road price for the picked variant and plain verdicts on back seat room, ride comfort, boot space, safety, build quality and real city mileage ("Not enough reviews yet" where under 3 reviews), one real quote, link to the car page. FAQ and ItemList structured data; FAQ answers are built from the data.
- Ranking is not hand-picked: the page runs `runRecommendation` with a fixed family-of-4 answer set (under ₹10L, any fuel/gearbox, partner + young kids, safety + low running costs) and keeps the top 5 publishable on-sale cars. Ranking is trimmed and wrapped in `unstable_cache` (1 day): uncached, the Supabase responses filled the page fetch cache and ran `next dev` out of memory.
- Added to `/guides` (first) and the sitemap. Submitted to IndexNow.
- Verified: typecheck, local render at 1280px and 375px (no horizontal overflow), live 200 for OAI-SearchBot with the short answer and FAQ schema in the HTML.

## 9 Nov 2026 — Eight "best car for X" guides from one settings list
- All data-driven shortlist guides now live in `lib/guides/rankedGuides.ts` (one entry = one page) and render through `app/guides/[slug]/page.tsx` + `components/RankedGuidePage.tsx`. The list also feeds the sitemap and the top of `/guides`. Hand-written guides keep their own folders (matched first); unknown slugs 404 (`dynamicParams = false`).
- Pages: family under ₹10L / ₹15L (10-15L) / ₹20L (15-20L), 7 seater under ₹20L, CNG under ₹10L, automatic under ₹10L, electric under ₹20L, first car for city driving. Each sets its own answers, the six verdict rows on each card and the FAQ topics. Each ends with links to the others.
- Profiles that mostly repeated another page's list were left out (family of 5 under ₹15L, highway under ₹15L, automatic under ₹15L).
- Verified: typecheck, all 8 render locally and live (200 for OAI-SearchBot, short answer present), 375px with no overflow, old guides 200, bad slug 404, sitemap has 8. Submitted to IndexNow.

## 2026-11-09: thin-evidence topics no longer count fully in rankings

- `lib/scoring/scoreRecommendation.ts`: each topic's score is pulled toward neutral by n/(n+2) claims (1 claim keeps a third), and a topic only counts fully toward the coverage multiplier from 3 claims up. `coverage_ratio` (used for the "Confident match" labels) is unchanged. Python `scripts/score_recommendation.py` mirrored (outside this repo).
- Effect: cars topping lists on 1-2 lucky reviews dropped (Taisor, XUV 7XO); Brezza now leads only where backed by 4-7 claims per topic and no longer tops the under-20-lakh list.
- `components/RankedGuidePage.tsx`: cache key bumped to ranked-guide-v2 so guides re-rank right away.
- Verified live: 3 guides show the new top 3; typecheck and persona tests pass.

## 2026-11-14: site-wide redesign, white and denim ("Denim")

- Replaced the dark Nightdrive theme. `app/globals.css` keeps the old token names with new values (see the comment at the top of the `@theme` block): `accent-rust` is now denim #27548a, `stage*` is a denim pane, `charcoal-*` are light greys. One font, Figtree (`app/fonts/Figtree-variable.woff2`).
- New home page `components/redesign/RedesignHome.tsx` + `Animations.tsx` (code-drawn looping illustrations, count-up numbers, scroll-driven car). Photos in `public/redesign/` are AI-generated, no brand badges.
- Phones (and the Android wrapper) open on the app-style `components/AppHome.tsx`, restyled, in place of the hero, journey and car grid; wider screens get the hero.
- Inner pages: denim title band (`.page-band`) on car reviews, car pages, comparisons, guides list and legal pages; shared-results page and Google button restyled; main buttons are 8px-radius.
- `LandingScreen.tsx`, `NightDriveScene.tsx`, `HomePageClient.tsx` and the old font files are unused but kept.
- Verified live: home (desktop + 375px), cars, a car page, guides, quotation, privacy, questionnaire step 1 all 200 and in the new look. Not viewed on screen after the change: results, saved searches, account, shared links, sign-in sheet.

## 2026-11-15: let browsers keep the tab icon for a week

- Found in Vercel request logs: Edge browsers on Windows (mostly India) were requesting `/favicon.ico` about 450-590 times a minute, about 348,000 requests in 13 hours, most of them "has it changed?" re-checks. Cause not confirmed. The Hobby plan includes about 1M requests a month.
- `next.config.mjs`: `headers()` rule sets `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` on `/favicon.ico` (was `max-age=0, must-revalidate`).
- Verified live: the icon returns the new header; home 200; www still redirects to the apex. Effect on request volume not measured yet.

## 2026-11-15: size of car now follows the budget

- Problem: the budget filter only checks price, so top trims of sub-4m cars (Syros EV at 21 lakh, Brezza at 16 lakh) topped 15-25 lakh searches, and "Very tight" parking pushed every budget back to sub-4m cars.
- `lib/scoring/recommend.ts`: new `SEGMENT_SIZE_RULES` per budget band. `segmentFitMultiplier()` marks a car down 12% per 100 mm it is shorter than the band's usual class (3900 mm at 10-15L, 4200 mm at 15-20L, 4300 mm at 20-25L and above; floor 0.5; nothing under 10L). `parkingPenaltyMultiplier()` now starts its length penalty no lower than 4000 / 4350 / 4400 mm for those bands, so a tight spot at 20-25L favours a 4.3-4.4 m SUV over a 4.6 m sedan. Each variant is judged against the selected band its own price sits in. Stored per car as `segment_fit_multiplier`.
- Checked against live data for every budget x parking answer: 20-25L "Very tight" went from Syros EV first to Creta Electric, Tekton, Duster; 5-10L and 10-15L lists unchanged apart from the Exter slipping one place at 10-15L.
- Verified live: home 200; `/guides/best-car-under-20-lakh-family` (runs the real recommender) now lists Creta Electric, Duster, Curvv EV, Tekton, Basalt.
- Deployed from this checkout, not from `Claude/web`, because another session had unfinished guide/home edits there.

## 2026-11-15: more links and more cars on the "best car for X" guides

- Why: `/guides/best-car-under-15-lakh-family` reached about 10th on Google six days after launch. Almost nothing on the site linked to the guides (only `/guides` and the guides themselves), each listed only 5 cars, and the search title had no year.
- New `lib/guides/guidePicks.ts` holds the guide rankings (moved out of `RankedGuidePage.tsx`) so guide pages and car pages share them. `guideRanksForCar()` gives the guides a car is in the top 5 of; it loads the review data once for all guides (`runRecommendations()` in `lib/scoring/runRecommendation.ts`) and never throws.
- `app/cars/[slug]/page.tsx`: new section "Where the <model> ranks in our shortlists" linking to each guide the car is on, with its rank.
- `components/RankedGuidePage.tsx`: new "5 more that came close" list under the top 5 (ranks 6 to 10, one line each with price, best and worst point, link to the review).
- `app/guides/[slug]/page.tsx`: search title now ends with the current year, e.g. "Best Car Under ₹15 Lakh for a Family (2026) | CarDhoondo".
- `components/redesign/RedesignHome.tsx`: footer has a "Popular shortlists" column linking to five guides.
- `next.config.mjs`: `staticPageGenerationTimeout: 180`. The first build failed because each car page ran eight separate rankings and passed the 60 second limit; fixed by the single data load above.
- Verified live: the 15 lakh guide shows the new title and five more cars; `/cars/maruti-brezza` links to three guides; the home page links to five guides.

## 2026-11-15: four more "best car for X" guides

- `lib/guides/rankedGuides.ts`: added `best-diesel-car-under-20-lakh`, `best-7-seater-car-under-25-lakh`, `best-car-for-family-of-5-under-15-lakh`, `best-petrol-car-under-20-lakh` (12 ranked guides in all).
- Chosen by running about 40 candidate profiles through the live recommender and keeping only those with 5+ published cars and a top five at least two cars different from every existing guide. Dropped for repeating an existing list: mileage, highway, automatic and electric at other budgets, safest under 10 lakh, bad roads, hills, elderly parents. Dropped for too few cars: 7 seater under 15 lakh (4), electric under 15 lakh (2), under 5 lakh (2).
- The diesel guide first showed highway mileage and safety, which 4 of its 5 cars have too few reviews for; swapped for highway stability and build quality.
- Seen while testing, not fixed: an "under 5 lakh" search ranks the Skoda Kodiaq second, which points to a missing or wrong price on one of its variants.
- Verified live: all four pages return 200 with five cars and five "came close" cars each; sitemap and `/guides` list 12.

## 22 Nov 2026: Questionnaire v4

Founder-led rework of the questions (decisions: docs/questionnaire_v4_decisions.md in the working copy). 10 questions instead of 11.
- Budget is a two-handle slider (3 to 25 lakh+, half-lakh steps to 20L) with a live "N cars fit" line from the new `/api/catalog-options`.
- Headcount + "Anyone needing extra care?" (kids: safety weight and child crash rating; parents: car height for easy entry; only adults: more back-seat weight). "Who rides" and "frustration" removed.
- Daily distance now also weighs long-drive comfort and EV claimed range. Parking checks width as well as length.
- Priorities: "What would you hate to compromise on?", pick 1 to 3, info panel, new options (trouble-free ownership, space) and "Balanced".
- New "Brands you love" (boosts themes where that brand's cars beat the average); "brands to skip" lists only brands that fit; best-known brands first.
- Tick boxes for multiple choice, circles for single choice, "or" divider with locking for none-type options.
- New answer ids, so old saved searches and the guides score exactly as before.
- Build fix: guide pages share one data load (fetchRecommendationData) and the build uses one worker; three builds had failed on Supabase statement timeouts.

## 22 Nov 2026: brand questions reworked (love vs skip)
- "Any brands you'd love to own?" is now a two-column grid of brand cards with the copy "We'll give them a nudge. You'll still see the best cars from every brand."
- "Any brands you'd never buy?" is a plain tick list ("We won't show their cars at all"), 8 brands first plus "Show all brands", so the two questions no longer look the same. The ticked box fills with denim on white rows.
- Brand traits (the themes boosted for a loved brand) no longer use parking (size, not brand personality), and a theme must beat the all-car average by 0.15 to count. Mahindra, Force and BYD now get only the small own-brand nudge.
- The results page shows "You like Toyota, so we leaned towards cars known for reliability and a good service network, whatever the brand." (`brand_love` on the recommend output.)
- Verified: typecheck, both screens at 375px with no horizontal scroll and no console errors, recommender output for Toyota / Mahindra / Toyota+VW. The results line itself was not seen on screen (a local submission writes to the production DB).

## 22 Nov 2026: budget slider gets typed Min / Max boxes
- Under the slider, "Min ₹[ ] lakh" and "Max ₹[ ] lakh" boxes. Any number is accepted; on Enter or leaving the box it is kept within ₹3 to 25 lakh, snapped to the slider's steps (₹50,000 up to 20 lakh, then ₹1 lakh) and kept below/above the other end; 25 shows as "lakh+".
- Tag "Drag or type", explainer "Drag both ends or type the amounts...".
- Verified at 375px: 6.2 -> ₹6 lakh, 40 -> ₹25 lakh+, typing 10 and tapping Continue directly saves ₹10 to ₹15 lakh. Deployed from this checkout (not Claude/web) because Claude/web holds another session's unfinished "decide" feature.

## 22 Nov 2026 — Compare my cars (/decide)
- New page `/decide`: the buyer adds any number of cars they are already stuck between (2 minimum, no cap; a gentle pointer to Find my car from 7 cars), answers 8 questions from the v4 questionnaire (seating, extra care, drive type, daily distance, parking, priorities, fuel limited to what the picked cars are sold in, gearbox), and sees the cars ranked by the same `recommend()` as Find my car. No budget or brand questions, no name/phone, nothing stored. Prices are New Delhi on-road.
- Result: verdict band (clear / close / too close to call, by the gap between #1 and #2), ranked list with a "vs #1" switch for every other car, "where each is ahead" areas with "Matters to you" tags and a short reviewer quote, a card per car (best variant, praise, complaints, size/comfort/fuel adjustments), plain reasons for cars that cannot fit, links to review and head-to-head pages.
- Code: `lib/decide/runDecision.ts`, `lib/decide/types.ts`, `app/api/decide/route.ts` (rate limit 30/10 min), `components/DecideFlow.tsx`, `app/decide/page.tsx`. `fetchCatalogOptions` now carries the model name (cache key v2).
- Entry points: home hero ("Already have cars in mind? Compare them"), phone home card, phone menu, journey "Exploring" stage, every car review page (car pre-picked) and head-to-head page (both pre-picked). Added to the sitemap.
- Verified live: /decide 200, links on home, car and compare pages, sitemap entry, API ranks Baleno/Punch/Swift.

## 22 Nov 2026 — Compare my cars card at the top of review pages
- New `components/DecideCta.tsx`: a card right under the title band of every on-sale car review page ("Deciding between the Baleno and another car?", button "Compare with another car" pre-picking the car, plus up to 3 one-tap "vs <rival>" chips from its published head-to-heads) and every head-to-head page ("Creta or Seltos: which one suits you?", both cars pre-picked). The old links at the bottom of those pages were removed (the top card replaces them).
- Verified live on /cars/maruti-baleno, /cars/tata-nexon and /compare/hyundai-creta-vs-kia-seltos; checked on phone and desktop width locally.

## 22 Nov 2026 — Compare my cars card is now a photo poster
- `DecideCta` on review and head-to-head pages is now a denim poster: the home page showroom photo (couple unsure, own AI image, no badges) with a thought bubble naming the matchup ("Baleno or Swift?", or "<model> or another car?" when a car has no published rival; "Creta or Seltos?" on head-to-heads), then the title, button and rival chips. Photo on top on phones, on the left from `sm` up. The bubble's dots lead to the couple, not to a car.
- Verified live on /cars/maruti-baleno and /compare/hyundai-creta-vs-kia-seltos; checked phone (375 px, no sideways scroll) and desktop locally.

## 22 Nov 2026 — Recommendations blend paper specs with reviews; "Fun to drive" priority
- Why: a 3,000-search simulation showed one or two cars owning each budget band (Duster in 39% of ₹18L+ top 3s on launch-period reviews alone), priorities changing only 20% of results, and Virtus/Kushaq/Taigun/Slavia at about 0%.
- `lib/scoring/specScores.ts` (new): per-variant spec scores (crash stars, airbags/ESC/AEB, power and torque per tonne, running cost per km, feature count, wheelbase/boot/width, and a lighter-lower body score for Fun to drive), blended inside their review themes (safety 60% spec, others 50%). Crash stars come from `lib/scoring/ncapRatings.json`, a checked Bharat NCAP + 2022-protocol Global NCAP table (46 of 89 cars tested), never CarDekho's NCAP fields. Global NCAP counts fully, Bharat NCAP alone half a star lower, untested = 2.5 stars.
- `recommend.ts`: v4 answers only. Topics not lifted by the user's answers count at 30% (priority-led), launch-review-only cars (Duster, Tekton, Bayon, Sorento, Syros EV, e Vitara, Hector Tomahawk/EV) count their claims at 60%. v3 answers and the guides score exactly as before.
- New priority "Fun to drive" (handling, overtaking, engine refinement, turbo lag, braking); persona chip "Fun to drive", title "Driver-focused".
- Result in simulation on the real code: priorities now change 35% of the top 3; Kushaq 16%, Virtus 6%, Taigun 5%, Slavia 5% of searches; Duster 3%, Tekton 1%.
- Verified: typecheck, persona tests, option renders and selects locally; deployed and the option is in the live JS.

## 24 Nov 2026 — Owner-topic pages, 120 more head-to-heads, three-way comparisons
- New `/cars/<slug>/problems`, `/cars/<slug>/pros`, `/cars/<slug>/mileage` (real range for EVs): every remark in real reviews on that topic, owners first, with source link, version and ownership length. Built in `lib/data/fetchCarTopics.ts` + `components/CarTopicPage.tsx`; a page exists only when it clears its evidence bar (3+ areas and 8+ quotes; mileage 5+ quotes from 3+ reviews). Live: 78 problems, 79 pros, 21 mileage. Creta and Nexon have no mileage page yet (2 and 1 mileage claims). Linked as chips on each review page.
- Comparisons: `RIVAL_PAIRS` (120 pairs from catalog rivals: same body type, EV with EV, similar price and length, checked by hand) and `COMPARISON_TRIOS` (35 three-way pages, `components/TrioComparison.tsx`) in `lib/cars/comparisons.ts`. Reversed slugs 308 to the canonical one. Trios listed on /compare and on review pages.
- Quotes from sponsored videos (title has "Branded Content"/"sponsored") are no longer shown anywhere; their 29 claims still count in scores.
- Sitemap 138 -> 465 URLs. Verified live with curl.

## 24 Nov 2026 — Guides moved to v4 scoring, 8 new guides, price sanity fix
- All "best car for X" guides now run on questionnaire v4 answers (`BASE_ANSWERS` in `lib/guides/rankedGuides.ts`): budget slider, extra care, priorities, so they get spec scores, checked crash ratings and priority-led weights like real visitors. Lists changed a lot (Kushaq, Victoris, Slavia, Verna now lead the ₹15-20 lakh family lists). `updated` date feeds the sitemap.
- 8 new guides (20 total): under ₹6 lakh, hatchback under ₹10 lakh, sedan under ₹15 lakh, SUV under ₹20 lakh, MPV, highway driving under ₹15 lakh, long drives under ₹25 lakh, elderly parents under ₹15 lakh. Body-type guides use `bodies` + new `lib/cars/guideBodyTypes.ts` to narrow the real ranking.
- Bug fixed: a duplicate Kodiaq row ("Selection L&amp;K", on-road price ₹46) was shown to ₹3-6 lakh budgets. `fetchRecommendationData` now drops any variant priced under ₹1 lakh. The bad row is still in the `variants` table.
- Verified live with curl.

## 2026-11-24: Body type question (q_body_type)
- New question "What kind of car do you have in mind?" in Core requirements, after extra care: Hatchback / Sedan / SUV ("Sits tall, with real road presence") / MUV, or the exclusive "Open to all, let CarDhoondo decide". Hard filter on the shapes ticked; only shapes with a car fitting earlier answers are listed.
- If no car of the chosen shapes fits, results fall back to the closest cars of any shape with a notice (`body_type_relaxed`).
- Data: `lib/cars/bodyStyles.json` (89 cars: 63 SUV, 9 hatchback, 8 sedan, 9 MUV), generated from `body_type` in `scripts/catalog_models.json` by `scripts/build_body_types.py` (outside this repo). Old saved searches and the guides have no q_body_type, so they score as before.
- Verified: typecheck, live-data runs (SUV/sedan/hatch/MUV/fallback/no answer), phone layout at 375px, deployed and found in production JS.

## 2026-11-24 — Budget question in Compare my cars

- `/decide` now asks the budget slider first. It starts wide enough to hold every version of the picked cars (untouched = no effect); the count reads "X of your N cars have a version in this range".
- Narrowing it picks the version of each car that fits and sets aside cars with none, with the reason "No version of it fits your budget (it costs Rs A to B lakh on-road in New Delhi)".
- `/api/decide` validates the range answer. Verified live: Creta vs Seltos at 8-13 lakh ranks Creta E and sets the Seltos aside.

## 24 Nov 2026 — Search titles and snippets from Search Console data
- Search Console (3 months: 13.5k impressions, 62 clicks, 0.5% CTR, avg position 31.7) showed comparisons typed as "x vs y (which is better)" and question searches ("is fortuner worth the price", "what mileage does the jimny deliver", "strengths and weaknesses of ...").
- Comparison titles now "<A> vs <B>: Which Is Better? (year)"; descriptions lead with who wins where. Car review titles "<car> Review (year): What Owners Really Say"; descriptions lead with what owners like and complain about. Trio titles carry the year.
- Car pages get FAQs (with FAQ schema): worth the price, strengths and weaknesses, real mileage/range (with an owner quote, when the mileage page exists), seating.
- "Fit & finish" label is now "Build quality" (searched phrase). "11 quick questions" updated to 12 everywhere visible (body type question added today).
- Verified live with curl.

## 24 Nov 2026 — Internal links to pages near page one
- `lib/popularPages.ts`: the 10 comparisons and 8 car reviews at Google position 1-20 in the 24 Nov Search Console export. Linked from every inner page's footer (`GuideFooter`), the home footer (two new columns, grid now 3 wide), first in the home comparison row, and a "Most read" block at the top of /compare.
- Refresh the list after each Search Console check (account mycardhoondo@gmail.com).
- Checked locally at desktop and 375 px (no sideways scroll); verified live with curl.

## 24 Nov 2026 — Data study: what Indian car owners complain about
- New `/guides/what-indian-car-owners-complain-about`: 10,467 statements from 636 reviews of 87 cars. Owners vs experts by theme, most and least criticised topics (with first-hand English owner quotes), service/reliability complaints by brand (brands with 40+ remarks), most/least criticised cars on sale (80+ rated remarks, 30+ from owners, launch-only cars excluded). Method section, Dataset schema, "Use these numbers" credit-and-link ask.
- Numbers are a dated snapshot: `node scripts/build_complaints_study.mjs` (from web/) writes `lib/studies/ownerComplaints.json`; bump DATE_MODIFIED in the page when refreshing. Sponsored and spillover claims excluded.
- Linked first on /guides, in every inner footer and the home footer. Checked at desktop and 375 px; verified live.

## 25 Nov 2026 — GA event names: one action, one name
- Split every shared event name so no two actions send the same name: `cta_click {location}` → `find_my_car_click_<where>` (12 names; the second hero button is now `stats_strip`, "compare" section → `old_vs_new`, phone home → `phone_card`/`phone_journey`); `questionnaire_step_complete {step}` → `questionnaire_step1_done`/`step2`/`step3`; `intro_field_start {field}` → `intro_name_started`/`intro_pincode_started`/`intro_phone_started`; `results_shared {method}` → `results_shared_native`/`_copy_link`/`_whatsapp`; `feedback_reaction`/`feedback_comment_added {context}` → `feedback_shortlist_*`/`feedback_evidence_*`; `search_saved {origin}` → `search_saved_from_results`/`_after_signin`; `auth_sheet_open {context}` → `auth_sheet_open_<source>` (new required `source` prop on AuthSheet: save_search, menu, account, reauth, saved_page). Full list: docs/analytics_events.md (Claude/ folder).
- Verified on cardhoondo.com: `find_my_car_click_phone_card` lands in dataLayer and /g/collect fires.

## 2026-11-28: topic page titles + "is it right for you" poster

- Problems titles now "<Car> Problems: N Real Complaints (2026)", descriptions say "problems and disadvantages" (GSC: problems pages rank 4-7 but CTR 1-2
## 2026-11-28: topic page titles + "is it right for you" poster

- Problems titles now "<Car> Problems: N Real Complaints (2026)", descriptions say "problems and disadvantages" (GSC: problems pages rank 4-7 but CTR 1-2 percent).
- Mileage titles keep the full brand name and the year.
- Poster on car review and topic pages now reads "Find out if the <model> is the right car for you" and pre-picks the car plus its two closest rivals on /decide.
- Verified live on cardhoondo.com.

## 2026-11-28: "Is the X worth buying?" pages

- New route /cars/<slug>/worth-buying (components/WorthBuyingPage.tsx): deterministic short answer from the share of rated areas reviewers are positive about, top loves and complaints with one quote each, who it suits / think twice, price + quote-check link, checked NCAP rating, "right car for you" poster near the top and Find my car at the end, FAQ schema.
- Exists only for cars on sale with both a pros and a problems page (hasWorthBuying in lib/data/fetchCarTopics.ts); 77 pages live, in the sitemap, linked from each car's review page chips and topic pages.
- Built because Search Console showed honest owner-verdict searches ("is X a good car", "is X worth the price") reaching us.

## 2026-11-28: reviewers' words never shown verbatim; pros pages become pros and cons

- Founder's decision (copyright): every review remark on the site is shown in our own words. scripts/paraphrase_quotes.ts rewrote all 10,609 distinct evidence quotes with Gemini into lib/quotes/paraphrases.json (10,580 kept); lib/quotes/paraphrase.ts looks them up. Car, topic, worth-buying, comparison, trio, ranked-guide, study, shared-result and results (facet_scores evidence) views use the rewrite and hide any remark without one. Quotation marks and italics removed; copy now says "summarised in our words"; home page sample quotes rewritten by hand.
- /cars/<slug>/pros is now a pros-and-cons page: title "<Car> Pros and Cons (2026): Owner Verdict", summary grid, pros then cons (each area on one side by its overall verdict, prosAndCons() in components/CarTopicPage.tsx).
- Cache keys bumped and car-pages tag invalidated. Verified live.

## 2026-11-29: Reliability pages
- New `/cars/<slug>/reliability` pages (components/ReliabilityPage.tsx): breakdowns and problems, service and running costs, service centre experience, both sides of each area, owners first, in our own words. Gate in lib/data/fetchCarTopics.ts: 10+ remarks, 8+ by owners, 4+ reviews, 4+ on breakdowns/faults, 6+ usable quotes. 23 cars live. Same "right car for you" poster and Find my car section as the other topic pages; linked from the car page, every topic page and the sitemap (578 URLs).
- Video titles scraped HTML-escaped ("&amp;") now decoded in cleanTitle.

## 2026-12-05: problems and mileage page titles rewritten for click rate

Search Console (last 7 days to 2 Dec): problems pages rank 5-7 but get 0.5-2% CTR; Fronx mileage had 1,068 impressions at 0.5%. Titles now lead with the short model name and use the words people search with ("Fronx Problems & Disadvantages: 104 Real Complaints (2026)", "Fronx Mileage (2026): Real-World City & Highway Reports"). Only `lib/cars/seo.ts` changed. Verified all 101 live problems/mileage titles are 60 characters or less.

## 2026-12-06: one car per family in shortlist and guides

Venue and Venue N Line (and Carens/Clavis, Gurkha 3/5-door, Bolero Neo/Neo+, Hector/Hector Plus, Thar/Thar Roxx) are separate car_ids, so both could take shortlist slots. `onePerFamily()` in `lib/scoring/recommend.ts` keeps the best-ranked member; hiding a car also blocks its sibling. Guides use it too (cache key ranked-guide-v5). Compare my cars unaffected (uses all_ranked_cars). Found from a real user who got Venue + Venue N Line on 1 Dec.

## 2026-12-06: Find my car asks "cars in mind?" first; one more worth a look

- `/questionnaire/core-requirements` opens on `FindStartChoice` for a fresh start: "Yes, I have a few in mind" goes to `/decide?from=find`; "No, start from zero" shows the questionnaire. Skipped when answers exist or with `?start=zero` (used by /decide links, so no loop).
- `/decide` accepts one car (`DECIDE_MIN_CARS = 1`).
- `runDecision` adds `suggestion`: the best car outside the picked list (same body types, fuels the picked cars come in unless a fuel was chosen, seats no more than the biggest pick, price at most 10% over the dearest version shown, one per family) when it beats the best pick by 8%+ in the same full-pool ranking, or the best fit when none of theirs fit. Card with "Add to my comparison" (re-runs with it) and review link.
- GA: `find_start_cars_in_mind`, `find_start_from_zero`, `decide_suggestion_shown`, `decide_suggestion_added`, `decide_suggestion_review_opened`.

## 2026-12-06: cars-in-mind path asks name, pincode, phone

- `/decide?from=find` shows `IntroStep` (eventPrefix `decide_intro`) after the questions; `/api/decide` takes name/pincode/phone_number/consent_notice_version (all or none; consent required), upserts `respondents`, records consent source `decide`, prices for the pincode city (`loadCityPrices`/`priceForCity` now exported), and stores the run in new table `decide_runs` (DDL in supabase/schema.sql, applied 6 Dec). Standalone /decide stays anonymous and unstored.
- Prices on /decide show their city; header says "No phone number needed" only off the find path.
- GA: `decide_intro_shown`, `decide_intro_{name,pincode,phone}_started`, `decide_intro_blocked`, `decide_intro_submitted`.

## 14 Dec 2026 — Compare my cars: every run stored, plus feedback
- `/api/decide` now stores every run in `decide_runs`, not only the cars-in-mind path. Anonymous runs have no contact details (`respondent_id` null) and an `entry` column saying where they started: the "Is the X right for me?" buttons on car, problems/pros/mileage, reliability, worth-buying, head-to-head and three-way pages pass `?via=<page kind>`; anything else is `direct`; the cars-in-mind path is `find_my_car`. Returns `run_id`.
- Results end with "Does this verdict feel right for you?" (the same three reactions and optional note as Find my car), saved via new `/api/decide/feedback` into new table `decide_feedback` (rate limit 20/min). GA events `feedback_decide_reaction`, `feedback_decide_comment`.
- Feedback card copy no longer uses em dashes.
- DB change applied to production first (additive: `decide_runs.entry`, `decide_feedback`, RLS on, service role only). Privacy policy already covers answers, results and feedback; no change.
- Verified live: car page button carries `via=car_page`; ran Punch/Exter/Swift, tapped "Not quite right" and added a note; run and feedback rows were stored correctly, then deleted.

## 2026-12-14 (late): 44 mileage pages unblocked, content gap tracker

- `lib/data/fetchCarTopics.ts`: the mileage page now keeps its own "already shown" list (like reliability). It used to share one with the problems and pros pages, which are built first, so it lost the remarks they had used and fell below its bar (5 remarks from 3 reviews). Cache keys bumped (`car-topics-v6`, `car-topic-availability-v7`).
- Result, verified live: mileage pages 23 to 67, sitemap 579 to 623 URLs; Sierra EV, Scorpio N, Grand Vitara, Tiago, Baleno, Fronx mileage pages return 200 and the car pages link to them.
- New `scripts/content_gap_tracker.mjs`: per car, which owner-topic pages are missing, how far the reviews are from each bar, ranked by Search Console demand. Writes `docs/seo/content_gaps_<date>.md` in the working folder.
- Not shipped: 204 Hyundai Creta remarks still have no own-words rewrite; `paraphrase_quotes.ts` failed because the Gemini prepaid credits are used up (HTTP 402). The same outage means no Find my car result has had its written summary since 29 Nov.

## 2026-12-16: Car pictures on car pages (test: Swift, Creta, Ertiga)

- `lib/cars/carPictures.ts`: list of cars with an illustration in `public/cars/<slug>.webp` (1200x800, made by `scripts/car_pictures.py` in the Claude workspace; marketing charter 4F).
- `/cars/<slug>` shows the picture below the title band with an "Illustration" caption, and uses it as the page's og:image. Cars without a picture are unchanged.
- Verified live: the three pages show the picture and og:image; Baleno (no picture) still uses the default og image.

## 2026-12-16 (later): Car picture moved into the title band

- Founder found the full-width grey picture under the band looked bad. The car is now a transparent cut-out (`public/cars/<slug>-cutout.webp`, background removed with rembg) sitting in the denim title band: right of the title on tablet/desktop, below it on phones, with a soft CSS ground shadow and a small "Illustration" caption. The 1200x800 studio version stays as og:image only.
- Checked locally at 800px and 375px (no horizontal scroll); verified live after deploy.

## 2026-12-19: Creta rewrites (Gemini back)

- Gemini prepaid credits were topped up (results summaries written again from 19 Dec). Ran `paraphrase_quotes.ts`: 224 new own-words rewrites (10,580 to 10,804), almost all Hyundai Creta.
- Verified live: Creta now has mileage and reliability pages (sitemap 623 to 625), problems page counts 84 complaints. IndexNow pinged Creta's 6 URLs.

## 2026-12-19: feedback fixes (seats in Compare my cars, review counts, duplicate button, question counts)
- Compare my cars no longer sets aside a car the buyer picked for having more seats than they need (XEV 9S vs 9E feedback); too few seats still rules a car out. `allowMoreSeats` option on `recommend()` / `passesStructuralFilters()`.
- Results "Reasons to like" showed weighted counts like "3.5999 reviews" for launch-review-only cars; `top_contributors` now carry the real count, and displays round as a safety for older saved results. Area names use `facetLabel()` ("NVH", "ADAS") and the em dash is gone.
- Removed the "Find my car" button under "How to pick the right car" (on phones it sat right after another one).
- Question counts: Find my car = 12, Compare my cars = 9 (compare/trio pages said 8); privacy table no longer says "11 questions" and lists the current questions.

## 2026-12-19: phone home gap
- Removed the big white gap above "How to pick the right car" on phones (two white sections' padding stacked once the journey band is hidden): 120px down to 48px. Desktop unchanged.

## 2026-12-19: owner pages, one question each

- Search Console showed Google picking the problems page for searches the worth-buying and reliability pages answer. Reliability title and heading no longer say "problems" (now "Breakdowns & Service Costs" / "breakdowns, servicing and long-term ownership"); the worth-buying FAQ asks what owners complain about instead of "biggest problems".
- New `OtherQuestions` strip near the top of every problems, pros, mileage, reliability and worth-buying page: links worded as the question each sibling page answers, plus the full review (passes the problems pages' standing to the review pages at position ~29). Bottom "More on" cards now say what each page covers (`topicLinkSub`).
- Verified live: Creta problems/reliability/worth-buying/mileage, Scorpio N pros, Gurkha reliability; all 625 sitemap URLs return 200.

## 2026-12-23: Maruti Swift owner reviews

- 11 more Swift videos extracted through the renewed Webshare proxy: 138 to 275 claims, 13 to 24 videos. Imported with the Maruti brand scores. 144 new own-words rewrites (10,804 to 10,948); two corrected by hand.
- Deployed from `cardhoondo-deploy`, not `Claude/web`, because another session had unfinished edits and dependency changes in `web/`. The only site change is `lib/quotes/paraphrases.json`.

## 2026-12-23: GA counts only visitors in India (bot filter)

- `lib/cookieConsent.ts`: analytics loads and sends only when the browser is on India's time zone and not automated (`navigator.webdriver`). Reason: a scraper running real browsers from dozens of countries passes the Vercel firewall challenge and filled GA's "Direct". Real visitors abroad are no longer counted; the site works the same for them.
- Verified live with headless Chrome: India zone sends hits; New York, Sao Paulo and an automated India browser load no GA at all.
- Deployed from `cardhoondo-deploy`; `Claude/web` has the same edit.

## 2026-12-23: Innova Crysta and Mahindra Bolero owner reviews

- Innova Crysta: 12 more videos, 53 to 185 claims, 19 videos with claims. Bolero: 12 more videos, 69 to 172 claims, 19 videos with claims. Imported with the Toyota and Mahindra brand scores. 237 new own-words rewrites (10,948 to 11,185); eight corrected by hand.
- Both cars now have all six pages (review, problems, pros, mileage, reliability, worth buying). Sitemap 626 to 638 URLs, all return 200.
- Deployed from `cardhoondo-deploy`; the only site change is `lib/quotes/paraphrases.json`.

## 2026-12-23: Bolero Neo, Bolero Neo Plus, Harrier EV, Amaze and Aura owner reviews

- Claims: Bolero Neo 46 to 228 (24 videos), Bolero Neo Plus 58 to 92 (9), Harrier EV 38 to 200 (21), Amaze 23 to 165 (15, third generation only), Aura 1 to 124 (16). Imported with the Mahindra, Tata, Honda and Hyundai brand scores.
- 644 new own-words rewrites (11,185 to 11,829): 39 written by hand after the Gemini call stalled, 14 corrected by hand.
- None of the five had a review page before. 29 new pages; Bolero Neo Plus has no reliability page yet (too few owner remarks on breakdowns). Sitemap 638 to 667 URLs.
- Deployed from `cardhoondo-deploy`; the only site change is `lib/quotes/paraphrases.json`.

## 24 Dec 2026: new form and results layouts, fault fixes

- Home page keeps the Denim design (small fixes: the Find my car button near the top on laptops, 12-question count, fresh fallback numbers).
- Questionnaire, results, evidence, compare, /decide, quote check, car, compare, guide and shared pages have new layouts in denim and white. One shared top bar: `components/SiteHeader.tsx`. Results start with an at-a-glance strip; topics with under 3 reviews say "Early sign".
- Colours are still tokens in `app/globals.css`; `.rd-btn-line` and a visible keyboard focus ring were added.
- Faults fixed: security headers, rate limits on more routes, stricter input checks in `/api/recommend` and `/api/writeup`, timeouts on Gemini and Supabase, last good data kept if the database stalls, results survive a refresh, own 404 and error pages, patched packages.

## 2026-12-24: S-Presso, Kwid, Nexon, Magnite and Sonet owner reviews

- Claims: S-Presso 0 to 175 (12 videos), Kwid 0 to 108 (8), Nexon 63 to 170 (17), Magnite 88 to 193 (20), Sonet 108 to 211 (20). Imported with the Maruti, Renault, Tata, Nissan and Kia brand scores.
- 594 new own-words rewrites (11,829 to 12,423); 16 corrected by hand. Two owners quoted "two stars" for the S-Presso; the checked result is 1 star, so those rewrites state no figure.
- 17 new pages: all six for S-Presso and Kwid, mileage and reliability for Nexon and Magnite, reliability for Sonet. S-Presso and Kwid can now be recommended and appear in guides. Sitemap 667 to 684 URLs, all return 200.
- Deployed from `cardhoondo-deploy`; the only site change is `lib/quotes/paraphrases.json`.

## 2026-12-24: car pictures for all 89 cars, on every page that shows a car

- Our own white illustrations (Gemini, redrawn from a reference photo, logos removed), each checked against its reference. The Swift was redrawn; its files are now `maruti-swift-v2*` so nobody keeps the cached old picture.
- New `components/CarPicture.tsx`, used on home (desktop and phone), car list, car and owner-topic pages, comparisons, three-way comparisons, guides, results, side-by-side view, evidence, Compare my cars, quote check and shared shortlists. Pages with several cars carry one "our own illustrations" line.
- Link previews of owner-topic pages now show the car; car pages name the picture in their structured data.

## 2026-12-24: Baleno, Dzire, Ertiga, Grand Vitara and Carens owner reviews

- Claims: Baleno 112 to 232 (12 new videos), Dzire 146 to 265 (13), Ertiga 120 to 226 (9), Grand Vitara 135 to 258 (11), Carens 83 to 170 (9), and Carens Clavis 132 to 145 (2, found in the Carens search). Imported one car at a time with the Maruti and Kia brand scores; the database stayed quick.
- 563 new own-words rewrites (12,423 to 12,986); 8 written or corrected by hand.
- 6 new pages: a reliability page for each of the six cars. Sitemap 684 to 690 URLs.
- Deployed from `cardhoondo-deploy`; the only site change is `lib/quotes/paraphrases.json`.

## 2026-12-24: Tata Aeris, MG Hector Tomahawk EV and PHEV added

- New cars in the catalog with specs, 25-city on-road prices and reviews: `tata_aeris` (178 claims, 11 videos), `mg_hector_tomahawk_ev` (145 claims, 10 videos, mostly owners), `mg_hector_tomahawk_phev` (81 claims, 6 expert road tests). Tomahawk is split into EV and PHEV car ids, as CarDekho lists them.
- `bodyStyles.json` rebuilt; Aeris in the compact sedan guide list, both Tomahawks in large SUV; `mg_hector_tomahawk_phev` added to `LAUNCH_REVIEWS_ONLY`; 8 new rival pairs (Aeris vs Dzire/Amaze/Aura, Tomahawk EV vs Harrier EV/XEV 9S/Carens Clavis EV, Tomahawk PHEV vs XUV 7XO/Safari); 405 new paraphrases.
- Deployed by git push (Vercel CLI was logged out on this machine).

## 2026-12-24: pictures for Aeris and both Tomahawks

- Own AI-redrawn white illustrations for `tata_aeris`, `mg_hector_tomahawk_ev`, `mg_hector_tomahawk_phev` (`public/cars/`, `lib/cars/carPictures.ts`, 92 cars).

## 2026-12-24: six best-sellers added (Altroz, i20, Grand i10 Nios, Kiger, Triber, Punch EV)
- Catalog rows, 25-city prices and owner/expert review claims imported for tata_altroz (105 claims), hyundai_i20 (86), hyundai_grand_i10_nios (80), renault_kiger (69), renault_triber (83), tata_punch_ev (79).
- Body types rebuilt (bodyStyles.json), guide body groups extended (guideBodyTypes.ts), 10 new rival head-to-heads (comparisons.ts).
- 503 new own-words paraphrases; AI-redrawn white car pictures for all six (carPictures.ts, public/cars).
- Follow-up: i20, Grand i10 Nios, Kiger and Triber claims regrouped (car-wide topics filed at model level) so their pages pass isPublishable; this push rebuilds the car-pages cache.

## 2026-12-24: Nissan Gravite, Toyota Urban Cruiser Ebella, Honda Alpha; e Vitara refresh
- Three new cars: catalog rows, 25-city prices, review claims (Gravite 86 / 9 videos, Ebella 66 / 8, Alpha 71 / 10), AI car pictures, body types (Gravite muv, Ebella and Alpha suv).
- Seven rival head-to-heads added in `lib/cars/comparisons.ts`; guide body groups updated.
- `LAUNCH_REVIEWS_ONLY`: Ebella and Alpha added (expert launch drives only); e Vitara removed (now has owner reviews up to 25,000 km).
- e Vitara: refreshed prices and city prices, 5 new owner reviews (43 claims).
- Paraphrases regenerated for the new remarks.

## 24 Dec 2026: Seven more cars: Glanza, Tiago EV, Comet EV, Atto 3, XUV 3XO EV, Aircross (+ Tigor EV data)
- Catalog, 25-city prices, pictures and fresh reviews for toyota_glanza (63 claims), tata_tiago_ev (73), mg_comet_ev (66), byd_atto_3 (68), mahindra_xuv_3xo_ev (67), citroen_c3_aircross (87; CarDekho now calls it "Aircross").
- tata_tigor_ev added to the catalog with prices and a picture, but only 19 claims: below the publish bar, so no pages yet.
- 14 rival head-to-heads added in comparisons.ts; Aircross BNCAP 5 stars in ncapRatings.json; new paraphrases.

## 24 Dec 2026: Reliability backfill for 15 cars
- New owner long-term videos read for Innova Hycross, XUV 7XO, Brezza, BE6, Exter, Victoris, Scorpio Classic, Punch, Jimny, Seltos, XEV 9S, Wagon R, XEV 9e, Elevate and Verna (current generation only; service, breakdown and warranty remarks), so each now clears the reliability page bar.
- Data imported to Supabase; 113 new paraphrases in paraphrases.json. Celerio is still short (few current-generation long-term owner videos).

## 25 Dec 2026: Owner review refresh for 9 cars

New owner remarks (data only, plus paraphrases.json) for Venue, Duster, Slavia, City, Compass (to clear the reliability page bar) and Scorpio N, Hyryder, Kushaq, Taigun (fresher 2026 owner reviews: service costs, mileage, E20, faults). Honda City: only 5th gen (2020+) owners used. Duster: new-generation owners are only 1 to 6 months in. All nine pass the reliability gate locally.

## 25 Dec 2026: About page and brand identity for Google

- New `/about` page (who runs the site, how cars are chosen, independence, contact). Static, no database reads. In the sitemap, top bar, phone menu and both footers (they used to jump to the home page's `#about` section, which still exists).
- `lib/brand.ts` holds the Organization/WebSite/founder structured data: `alternateName` "Car Dhoondo" (the founder writes the brand as two words), founder, address, and `sameAs` with the Crunchbase profile. Add LinkedIn there once that page exists.
- Guide bylines link to `/about`; the guide author in structured data points there too.
- Founding date is given as 2026 only, because some guides were published on 23 Aug 2026.
