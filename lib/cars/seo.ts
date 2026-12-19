import { MAX_DESCRIPTION_CHARS, MAX_TITLE_CHARS } from "../seo";

/** First candidate that fits the budget; the last one is the fallback. */
function firstFitting(candidates: string[], max: number): string {
  return candidates.find((c) => c.length <= max) ?? candidates[candidates.length - 1];
}

/** The year in a title tells a searcher the page is current; it rolls over by itself (pages re-render daily). */
function year(): number {
  return new Date().getFullYear();
}

/** e.g. "Hyundai Exter Review (2026): What Owners Really Say". Search
 * Console (Nov 2026) showed review searches typed as "<brand> <model> review". */
export function carPageTitle(name: string, model: string): string {
  const y = year();
  return firstFitting(
    [
      `${name} Review (${y}): What Owners Really Say`,
      `${name} Review (${y}): Owner Verdict`,
      `${model} Review (${y}): What Owners Really Say`,
      `${name} Review (${y})`,
      `${name} Review`,
    ],
    MAX_TITLE_CHARS,
  );
}

/** Leads with the verdict itself (what owners like and complain about), so the
 * snippet answers the search before the click. Drops detail until it fits. */
export function carPageDescription(
  name: string,
  sources: number,
  price: string | null,
  likes: string[],
  complaints: string[],
): string {
  const like = likes.length ? `Owners like its ${joinTwo(likes)}` : null;
  const dislike = complaints.length ? `complain about its ${joinTwo(complaints)}` : null;
  const verdict = like && dislike ? `${like} and ${dislike}.` : like ? `${like}.` : dislike ? `Owners ${dislike}.` : "";
  return firstFitting(
    [
      `${name} review: ${verdict} From ${sources} owner and expert reviews${price ? `, price ${price}` : ""}.`,
      `${name} review: ${verdict} From ${sources} owner and expert reviews.`,
      `${name}: ${verdict} From ${sources} real reviews.`,
      `${name} review from ${sources} owner and expert reviews: what people like and common complaints.`,
    ],
    MAX_DESCRIPTION_CHARS,
  );
}

/** e.g. "Creta vs Seltos: Which Is Better? (2026) | CarDhoondo". People type
 * comparisons as bare models, often with "which is better" (Search Console, Nov 2026). */
export function comparisonTitle(nameA: string, nameB: string, modelA: string, modelB: string): string {
  const y = year();
  return firstFitting(
    [
      `${nameA} vs ${nameB}: Which Is Better? (${y})`,
      `${modelA} vs ${modelB}: Which Is Better? (${y}) | CarDhoondo`,
      `${modelA} vs ${modelB}: Which Is Better? (${y})`,
      `${modelA} vs ${modelB} (${y})`,
    ],
    MAX_TITLE_CHARS,
  );
}

/** Leads with who wins where, from the page's own verdicts. */
export function comparisonDescription(
  modelA: string,
  modelB: string,
  sources: number,
  aWins: string[],
  bWins: string[],
): string {
  const verdict =
    aWins.length && bWins.length
      ? `Owners rate the ${modelA} better for ${joinTwo(aWins)}, the ${modelB} for ${joinTwo(bWins)}.`
      : aWins.length
        ? `Owners rate the ${modelA} better for ${joinTwo(aWins)}; the ${modelB} is not clearly ahead anywhere.`
        : bWins.length
          ? `Owners rate the ${modelB} better for ${joinTwo(bWins)}; the ${modelA} is not clearly ahead anywhere.`
          : `Owners rate the ${modelA} and ${modelB} about the same in every area.`;
  return firstFitting(
    [
      `${modelA} or ${modelB}? ${verdict} From ${sources} owner and expert reviews, with prices.`,
      `${modelA} or ${modelB}? ${verdict} From ${sources} real reviews.`,
      `${modelA} or ${modelB}? ${verdict}`,
      `${modelA} or ${modelB}? Where each one wins, from ${sources} owner and expert reviews, with prices.`,
    ],
    MAX_DESCRIPTION_CHARS,
  );
}

function joinTwo(items: string[]): string {
  const xs = items.slice(0, 2);
  return xs.length === 2 ? `${xs[0]} and ${xs[1]}` : (xs[0] ?? "");
}

/** Titles for the owner-topic pages (/cars/<slug>/problems | pros | mileage).
 * Problems pages rank 4-7 but drew only 1-2% clicks (Search Console, 28 Nov
 * 2026), so the title now carries a count and the year, which searchers scan
 * for. `count` = critical remarks on the page; left out when it is small. */
export function topicTitle(
  kind: "problems" | "pros" | "mileage" | "reliability",
  name: string,
  model: string,
  isEv: boolean,
  count = 0,
): string {
  const m = isEv ? "Real Range" : "Real Mileage";
  const y = year();
  const n = count >= 5 ? `${count} ` : "";
  const sets = {
    // 5 Dec 2026: still 0.5-2% CTR at position 5-7. Searches are typed as the
    // bare model plus "problems / issues / disadvantages / negative reviews",
    // so the short model name leads and the title carries those words.
    problems: [
      `${model} Problems & Disadvantages: ${n}Real Complaints (${y})`,
      `${model} Problems & Issues: ${n}Real Complaints (${y})`,
      `${model} Problems & Disadvantages (${y})`,
      `${model} Problems & Issues (${y})`,
      `${model} Problems (${y})`,
    ],
    pros: [
      `${name} Pros and Cons (${y}): Owner Verdict`,
      `${model} Pros and Cons (${y}): Owner Verdict`,
      `${model} Pros and Cons (${y})`,
      `${model} Pros and Cons`,
    ],
    reliability: [
      // 19 Dec 2026: was "Problems and Service Costs", which competed with the
      // problems page for "<model> problems" searches. Reliability owns
      // "is X reliable / breakdowns / service cost / long term".
      `${name} Reliability (${y}): Breakdowns & Service Costs`,
      `${name} Reliability (${y}): What Owners Report`,
      `${model} Reliability (${y}): Breakdowns & Service Costs`,
      `${model} Reliability (${y}): What Owners Report`,
      `${model} Reliability (${y})`,
    ],
    // 5 Dec 2026: Fronx mileage drew 1,068 impressions in a week at 0.5% CTR.
    // Searches read "<model> mileage", "<model> mileage real world".
    mileage: [
      `${model} ${isEv ? "Range" : "Mileage"} (${y}): Real-World City & Highway Reports`,
      `${model} ${isEv ? "Range" : "Mileage"} (${y}): Real-World City & Highway`,
      `${model} ${m} (${y}): City & Highway`,
      `${model} ${m} (${y})`,
    ],
  } as const;
  return firstFitting([...sets[kind]], MAX_TITLE_CHARS);
}

/** Reliability pages: "is X reliable", "X maintenance cost", "X long term review". */
export function reliabilityDescription(model: string, owners: number, sources: number, complaints: string[]): string {
  const c = complaints.slice(0, 2).join(", ");
  return firstFitting(
    [
      `Is the ${model} reliable? ${owners} owner reports from ${sources} reviews on breakdowns, service costs and the service centre${c ? `. Most raised: ${c}` : ""}.`,
      `Is the ${model} reliable? ${owners} owner reports from ${sources} reviews on breakdowns, service costs and the service centre.`,
      `Is the ${model} reliable? Owner reports on breakdowns, service costs and the service centre.`,
    ],
    MAX_DESCRIPTION_CHARS,
  );
}

export function topicDescription(
  kind: "problems" | "pros" | "mileage" | "reliability", // reliability pages use reliabilityDescription
  model: string,
  count: number,
  sources: number,
  areas: string[],
  isEv: boolean,
  cons: string[] = [],
): string {
  const list = areas.slice(0, 3).join(", ");
  const n = count >= 5 ? `${count} ` : "";
  const cands =
    kind === "problems"
      ? [
          `${model} problems and disadvantages owners report${list ? `: ${list}` : ""}. ${count >= 5 ? `${count} real` : "Real"} complaints from ${sources} reviews, no sponsored opinions.`,
          `${model} problems and disadvantages${list ? `: ${list}` : ""}. ${count >= 5 ? `${count} real` : "Real"} complaints from ${sources} owner and expert reviews.`,
          `${model} problems and disadvantages: ${n}real complaints from ${sources} owner and expert reviews.`,
          `${model} problems and disadvantages, from real owner and expert reviews.`,
        ]
      : kind === "pros"
        ? [
            ...(cons.length
              ? [
                  `${model} pros and cons from ${sources} owner and expert reviews. Pros: ${areas.slice(0, 2).join(", ")}. Cons: ${cons.slice(0, 2).join(", ")}.`,
                  `${model} pros and cons. Pros: ${areas.slice(0, 2).join(", ")}. Cons: ${cons.slice(0, 2).join(", ")}.`,
                ]
              : []),
            `What owners and experts like about the ${model}, from ${count} remarks in real reviews${list ? `: ${list}` : ""}.`,
            `What owners and experts like about the ${model}, from ${count} remarks in real reviews.`,
            `What owners and experts like about the ${model}.`,
          ]
        : [
            `How much ${isEv ? "range" : "mileage"} does the ${model} really give? ${count} owner and expert reports, city and highway, by ${isEv ? "version" : "fuel"}. Not the claimed figure.`,
            `${model} ${isEv ? "real-world range" : "real mileage"} in the city and on the highway, from ${count} remarks in ${sources} owner and expert reviews, by ${isEv ? "version" : "fuel"}.`,
            `${model} ${isEv ? "real-world range" : "real mileage"} from ${count} remarks in ${sources} owner and expert reviews.`,
            `${model} ${isEv ? "real-world range" : "real mileage"} from owner and expert reviews.`,
          ];
  return firstFitting(cands, MAX_DESCRIPTION_CHARS);
}

/** e.g. "Creta vs Seltos vs Hyryder: Owner Verdict | CarDhoondo". */
export function trioTitle(models: string): string {
  return firstFitting(
    [`${models}: Which Is Best? (${year()})`, `${models}: Which Is Best?`, `${models} | CarDhoondo`, models],
    MAX_TITLE_CHARS,
  );
}

export function trioDescription(models: string[], sources: number): string {
  const [a, b, c] = models;
  return firstFitting(
    [
      `${a}, ${b} or ${c}? See which one leads on mileage, comfort, space and more, from ${sources} owner and expert reviews, with prices.`,
      `${a}, ${b} or ${c}? Which one leads where, from ${sources} owner and expert reviews.`,
      `${a} vs ${b} vs ${c}: which one leads where, from real reviews.`,
    ],
    MAX_DESCRIPTION_CHARS,
  );
}

/** "Is the X worth buying?" pages: Search Console (Nov 2026) showed searches
 * like "is fortuner worth the price", "is tata nexon ev a good car". */
export function worthBuyingTitle(name: string, model: string): string {
  const y = year();
  return firstFitting(
    [
      `Is the ${name} Worth Buying? Owner Verdict (${y})`,
      `Is the ${model} Worth Buying? Owner Verdict (${y})`,
      `Is the ${model} Worth Buying? (${y})`,
      `${model}: Worth Buying? (${y})`,
    ],
    MAX_TITLE_CHARS,
  );
}

export function worthBuyingDescription(model: string, likes: string[], complaints: string[], sources: number): string {
  const y = year();
  const both =
    likes.length && complaints.length
      ? `Owners like its ${joinTwo(likes)} but complain about its ${joinTwo(complaints)}.`
      : likes.length
        ? `Owners like its ${joinTwo(likes)}.`
        : "";
  return firstFitting(
    [
      `Is the ${model} worth buying in ${y}? ${both} Short answer, who it suits, price and crash rating.`,
      `Is the ${model} worth buying? ${both} From ${sources} owner and expert reviews.`,
      `Is the ${model} worth buying? ${both}`,
      ...(likes.length && complaints.length
        ? [`Is the ${model} worth buying? Owners like its ${likes[0]} but complain about its ${complaints[0]}. Short answer, who it suits, price, crash rating.`,
           `Is the ${model} worth buying? Owners like its ${likes[0]}, complain about its ${complaints[0]}. Who it suits and who should skip it.`]
        : []),
      `Is the ${model} worth buying? The short answer, who it suits and who should skip it, from ${sources} real reviews.`,
    ],
    MAX_DESCRIPTION_CHARS,
  );
}
