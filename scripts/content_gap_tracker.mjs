/**
 * Content gap tracker: which owner-topic pages each car is missing, how far
 * its review data is from each page's bar, and how much Google demand the car
 * already has. Ranks the gaps so scraping goes where it pays first.
 *
 *   node scripts/content_gap_tracker.mjs [path/to/gsc_car_demand.json]
 *
 * Run from web/. Reads the real database (service role) and the live sitemap.
 * Writes docs/seo/content_gaps_<date>.md. Demand file defaults to the newest
 * data/seo/gsc_car_demand_*.json (Search Console, per car: [clicks, impressions]).
 *
 * The bars mirror lib/data/fetchCarTopics.ts (mileage: 5 remarks from 3
 * sources; reliability: 10 remarks, 8 from owners, 4 sources, 4 on breakdowns
 * and wear) and lib/cars/featured.ts (a car page: 60 claims, 5 sources). They
 * count claims, not shown quotes, so a car can sit just above a bar here and
 * still lack the page (too few remarks with a paraphrase or the right length).
 * Keep these numbers in step if the bars change there.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const ROOT = new URL("../../", import.meta.url);
const env = {};
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// --- Google demand per car
const seoDir = new URL("data/seo/", ROOT);
const demandPath =
  process.argv[2] ??
  new URL(readdirSync(seoDir).filter((f) => f.startsWith("gsc_car_demand_")).sort().pop(), seoDir);
const demand = JSON.parse(readFileSync(demandPath, "utf8"));

// --- launch-reviews-only cars (from the recommender)
const recommendSrc = readFileSync(new URL("../lib/scoring/recommend.ts", import.meta.url), "utf8");
const launchBlock = recommendSrc.match(/LAUNCH_REVIEWS_ONLY = new Set\(\[([\s\S]*?)\]\)/)?.[1] ?? "";
const launchOnly = new Set([...launchBlock.matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]));

// --- live pages from the sitemap
const sitemap = await (await fetch("https://cardhoondo.com/sitemap.xml")).text();
const live = {};
for (const [, path] of sitemap.matchAll(/<loc>https:\/\/cardhoondo\.com(\/cars\/[^<]+)<\/loc>/g)) {
  const [, , slug, topic] = path.split("/");
  (live[slug] ??= new Set()).add(topic || "review");
}

// --- catalog and claims
const { data: cars, error: carsErr } = await db.from("cars").select("car_id, brand, model, on_sale");
if (carsErr) throw carsErr;
const claims = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db
    .from("review_claims")
    .select("car_id, theme, source_type, video_id, post_id, source_title, published_at")
    .range(from, from + 999);
  if (error) throw error;
  claims.push(...data);
  if (data.length < 1000) break;
}
const byCar = new Map();
for (const c of claims) (byCar.get(c.car_id) ?? byCar.set(c.car_id, []).get(c.car_id)).push(c);

const src = (c) => String(c.video_id ?? c.post_id ?? "");
const SPONSORED = /spillover|branded content|sponsored|paid partnership/i;
const RELIABILITY_THEMES = ["reliability", "service_cost", "after_sales_dealer"];
const slugOf = (id) => id.replace(/_/g, "-");
const short = (need, have) => Math.max(0, need - have);

const rows = [];
const catalogIds = new Set(cars.map((c) => c.car_id));
for (const carId of new Set([...catalogIds, ...byCar.keys()])) {
  const car = cars.find((c) => c.car_id === carId);
  const cl = byCar.get(carId) ?? [];
  const slug = slugOf(carId);
  const pages = live[slug] ?? new Set();
  const owners = cl.filter((c) => c.source_type === "ownership");
  const mil = cl.filter((c) => c.theme === "mileage_efficiency");
  const rel = cl.filter((c) => RELIABILITY_THEMES.includes(c.theme) && !SPONSORED.test(String(c.source_title ?? "")));
  const newest = cl.map((c) => c.published_at).filter(Boolean).sort().pop() ?? null;
  const [clicks, impressions] = demand[slug] ?? [0, 0];

  const need = {
    page: pages.has("review") ? null : { claims: short(60, cl.length), sources: short(5, new Set(cl.map(src)).size) },
    mileage: pages.has("mileage") ? null : { remarks: short(5, mil.length), sources: short(3, new Set(mil.map(src)).size) },
    reliability: pages.has("reliability")
      ? null
      : {
          remarks: short(10, rel.length),
          owner: short(8, rel.filter((c) => c.source_type === "ownership").length),
          sources: short(4, new Set(rel.map(src)).size),
          core: short(4, rel.filter((c) => c.theme === "reliability").length),
        },
  };
  rows.push({
    carId,
    name: car ? `${car.brand} ${car.model}` : carId,
    inCatalog: !!car,
    onSale: car ? car.on_sale !== false : null,
    launchOnly: launchOnly.has(carId),
    claims: cl.length,
    sources: new Set(cl.map(src)).size,
    ownerClaims: owners.length,
    ownerSources: new Set(owners.map(src)).size,
    newest,
    pages: [...pages].sort(),
    clicks,
    impressions,
    need,
  });
}

// --- format
const today = new Date().toISOString().slice(0, 10);
const fmtNeed = (n) =>
  Object.entries(n)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `+${v} ${k}`)
    .join(", ") || "at the bar (check quotes/paraphrases)";
const ageMonths = (d) => (d ? Math.round((Date.now() - Date.parse(d)) / (30.4 * 86400000)) : null);

const onSaleWithPage = rows.filter((r) => r.onSale && r.pages.includes("review"));
const gapRows = (kind) =>
  onSaleWithPage
    .filter((r) => r.need[kind])
    .sort((a, b) => b.impressions - a.impressions)
    .map(
      (r) =>
        `| ${r.name} | ${r.impressions} | ${r.ownerClaims} from ${r.ownerSources} | ${fmtNeed(r.need[kind])} |${r.launchOnly ? " launch reviews only |" : " |"}`,
    );

const noPage = rows
  .filter((r) => !r.pages.includes("review") && r.onSale !== false)
  .sort((a, b) => b.claims - a.claims)
  .map(
    (r) =>
      `| ${r.name} | ${r.inCatalog ? "yes" : "**no**"} | ${r.claims} from ${r.sources} | ${r.need.page ? fmtNeed(r.need.page) : ""} |`,
  );

const stale = onSaleWithPage
  .filter((r) => ageMonths(r.newest) !== null && ageMonths(r.newest) >= 6)
  .sort((a, b) => b.impressions - a.impressions)
  .map((r) => `| ${r.name} | ${r.newest.slice(0, 10)} | ${ageMonths(r.newest)} | ${r.impressions} |`);

const launches = onSaleWithPage
  .filter((r) => r.launchOnly)
  .map((r) => `| ${r.name} | ${r.pages.join(", ")} | ${r.ownerClaims} from ${r.ownerSources} | ${r.impressions} |`);

const md = `# Content gaps, ${today}

Made by \`node scripts/content_gap_tracker.mjs\` (from \`web/\`). Google demand = Search Console impressions on all of the car's pages over 28 days (\`${String(demandPath).split(/[\\/]/).pop()}\`). "Short by" counts review claims against each page's bar; a car at the bar can still lack the page if too few remarks have a paraphrase. Re-run after every import.

Totals: ${rows.length} cars with a catalog row or claims; ${onSaleWithPage.length} on sale with a review page; ${onSaleWithPage.filter((r) => r.pages.includes("mileage")).length} with mileage, ${onSaleWithPage.filter((r) => r.pages.includes("reliability")).length} with reliability.

## 1. Missing reliability pages (by Google demand)

Bar: 10 remarks on breakdowns, running cost or service; 8 from owners; 4 sources; 4 on breakdowns and wear. Owner reviews are what's missing almost everywhere.

| Car | Impressions | Owner claims (videos) | Short by | Note |
|---|---|---|---|---|
${gapRows("reliability").join("\n")}

## 2. Missing mileage pages (by Google demand)

Bar: 5 mileage remarks from 3 sources.

| Car | Impressions | Owner claims (videos) | Short by | Note |
|---|---|---|---|---|
${gapRows("mileage").join("\n")}

## 3. On sale (or unknown) with no review page at all

Bar: 60 claims from 5 sources (plus rated areas). "In catalog: no" means it needs a catalog row, 25-city prices and a body type first (CLAUDE.md, data pipeline).

| Car | In catalog | Claims (sources) | Short by |
|---|---|---|---|
${noPage.join("\n")}

## 4. Launch-reviews-only cars (lever 1: add owner reviews as they appear)

| Car | Live pages | Owner claims (videos) | Impressions |
|---|---|---|---|
${launches.join("\n")}

## 5. Stale: newest review 6+ months old

| Car | Newest review | Months | Impressions |
|---|---|---|---|
${stale.join("\n")}

## 6. New launches we don't cover yet

Kept by hand in [launch_tracker.md](launch_tracker.md) (this file is regenerated, that one is not).
`;
const out = new URL(`docs/seo/content_gaps_${today}.md`, ROOT);
writeFileSync(out, md);
console.log(`Wrote ${out.pathname}`);
console.log(`reliability gaps ${gapRows("reliability").length}, mileage gaps ${gapRows("mileage").length}, no page ${noPage.length}, stale ${stale.length}`);
