import CarPicture from "./CarPicture";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Breadcrumbs from "./Breadcrumbs";
import DecideCta from "./DecideCta";
import { CardLink, OtherQuestions, Quote, Section, Verdict, topicLinkLabel, topicLinkSub, topicPath } from "./CarTopicPage";
import { GuideFooter, GuideNav } from "./GuideLayout";
import { SITE_URL, carIdToSlug } from "../lib/cars/featured";
import { formatLongDate, joinList, priceRangeText } from "../lib/cars/format";
import { facetLabel, facetLabelInline } from "../lib/cars/labels";
import { availableTopics } from "../lib/data/fetchCarTopics";
import type { CarTopics, TopicFacet } from "../lib/data/fetchCarTopics";
import type { PublishedComparison } from "../lib/data/fetchComparisons";
import ncapRatings from "../lib/scoring/ncapRatings.json";

/**
 * /cars/<slug>/worth-buying: "Is the X worth buying?" A short, deterministic
 * verdict built only from the car's review scores and quotes (no AI text):
 * the share of rated areas owners and experts are positive about, what they
 * love, what they complain about, who it suits, who should skip it, price and
 * the checked crash rating. Built because Search Console (Nov 2026) showed
 * Google ranks our honest owner-verdict pages well ("is X a good car",
 * "X disadvantages"). Opens and ends on the product.
 */

export const WORTH_BUYING_SLUG = "worth-buying";

export function worthBuyingPath(carId: string): string {
  return `/cars/${carIdToSlug(carId)}/${WORTH_BUYING_SLUG}`;
}

// Buyer situations a strongly rated area speaks to. Areas not listed here
// fall back to "you care most about its <area>".
const SUITS: Record<string, string> = {
  rear_legroom_kneeroom: "families who often seat adults in the back",
  cabin_space: "families who want a roomy cabin",
  third_row_usability: "families who need a third row they will actually use",
  boot_space_usable: "road trips with a lot of luggage",
  mileage_efficiency: "high daily running, where fuel cost adds up",
  city_mileage_actual: "daily city running, where fuel cost adds up",
  highway_mileage_actual: "frequent highway trips on a budget",
  highway_stability: "frequent highway trips at speed",
  highway_overtaking: "frequent highway trips with lots of overtaking",
  suspension_softness: "bad roads and long hours in the car",
  ride_quality: "bad roads and long hours in the car",
  seat_cushioning_support: "long drives where seat comfort matters",
  city_drivability: "daily stop-and-go city traffic",
  parking_maneuverability: "tight city streets and parking",
  turning_radius: "tight city streets and parking",
  width_tight_spaces: "tight city streets and parking",
  power_drivability: "people who enjoy driving and want a strong engine",
  engine_refinement: "people who want a smooth, quiet engine",
  nvh_refinement: "people who want a quiet cabin",
  handling_cornering: "people who enjoy winding roads",
  feature_tech: "buyers who want a feature-rich cabin",
  connected_car_features: "buyers who want a feature-rich cabin",
  sunroof_quality: "buyers who want a feature-rich cabin",
  audio_system_quality: "buyers who want a feature-rich cabin",
  safety_build_quality: "safety-first buyers",
  crash_rating_perception: "safety-first buyers",
  airbag_adequacy: "safety-first buyers",
  fit_finish_quality: "buyers who notice build quality",
  reliability: "buyers who want low-hassle ownership",
  engine_gearbox_issues: "buyers who want low-hassle ownership",
  breakdown_frequency: "buyers who want low-hassle ownership",
  service_cost: "keeping running costs low",
  routine_service_cost: "keeping running costs low",
  spare_parts_cost: "keeping running costs low",
  resale_value: "buyers who plan to sell in a few years",
  resale_demand: "buyers who plan to sell in a few years",
  ground_clearance_practicality: "rough roads, speed breakers and ghat sections",
  offroad_traction_capability: "rough roads and light off-roading",
  climate_control_effectiveness: "hot summers, where a strong AC matters",
};

const MIN_RATED_AREAS = 5;

type Ncap =
  | { status: "tested"; bncap?: { adult_stars: number; child_stars: number; tested: string }; gncap?: { adult_stars: number; child_stars: number; tested: string } }
  | { status: string; note?: string };

export function shortAnswer(t: CarTopics): { headline: string; detail: string; positiveShare: number; rated: number } {
  const { model } = t.car;
  const rated = t.car.facets.filter((f) => f.claimCount >= 3);
  const pos = rated.filter((f) => f.score >= 0.2).length;
  const share = rated.length ? pos / rated.length : 0;
  const strongNeg = rated.filter((f) => f.score <= -0.6 && f.claimCount >= 5);
  const loves = topLoves(t).slice(0, 2).map((f) => facetLabelInline(f.facet));
  const gripes = topComplaints(t).slice(0, 2).map((f) => facetLabelInline(f.facet));
  const pct = Math.round(share * 100);
  const base = `Owners and experts are positive about ${pos} of the ${rated.length} areas they rated (${pct}%).`;
  if (rated.length < MIN_RATED_AREAS) {
    return { headline: `Too early to say for most buyers.`, detail: `${base} That is not enough rated areas for a firm answer yet.`, positiveShare: share, rated: rated.length };
  }
  if (share >= 0.7 && strongNeg.length === 0) {
    return {
      headline: `Yes, for most buyers.`,
      detail: `${base} ${gripes.length ? `The main things to check before you buy are its ${joinList(gripes)}.` : ""}`,
      positiveShare: share,
      rated: rated.length,
    };
  }
  if (share >= 0.5) {
    return {
      headline: gripes.length ? `Yes, if you can live with its ${joinList(gripes)}.` : `Yes, for most buyers.`,
      detail: `${base}${loves.length ? ` It wins people over with its ${joinList(loves)}.` : ""}`,
      positiveShare: share,
      rated: rated.length,
    };
  }
  return {
    headline: loves.length
      ? `Only if its ${joinList(loves)} matter more to you than its ${joinList(gripes)}.`
      : `Only after a long test drive.`,
    detail: `${base} Reviewers raise more doubts than praise for the ${model}, so compare it with its rivals before you decide.`,
    positiveShare: share,
    rated: rated.length,
  };
}

/** Praised areas the overall verdict also backs (not mixed ones). */
function topLoves(t: CarTopics): TopicFacet[] {
  return (t.pros ?? []).filter((f) => f.score === null || f.score >= 0.2);
}

/** Criticised areas whose overall verdict is not positive. */
function topComplaints(t: CarTopics): TopicFacet[] {
  return (t.problems ?? []).filter((f) => f.score === null || f.score < 0.2);
}

function phrases(facets: TopicFacet[], max: number): string[] {
  const out: string[] = [];
  for (const f of facets) {
    const p = SUITS[f.facet] ?? `people who care most about its ${facetLabelInline(f.facet)}`;
    if (!out.includes(p)) out.push(p);
    if (out.length >= max) break;
  }
  return out;
}

function crashLine(carId: string, model: string): string {
  const r = (ncapRatings as Record<string, Ncap>)[carId];
  if (r && r.status === "tested" && "bncap" in r && r.bncap) {
    return `${r.bncap.adult_stars} stars for adults and ${r.bncap.child_stars} for children in Bharat NCAP (tested ${r.bncap.tested}).`;
  }
  if (r && r.status === "tested" && "gncap" in r && r.gncap) {
    return `${r.gncap.adult_stars} stars for adults and ${r.gncap.child_stars} for children in Global NCAP (tested ${r.gncap.tested}).`;
  }
  return `The ${model} has not been crash-tested by Bharat NCAP or under Global NCAP's current rules, so there is no official crash rating to go on.`;
}

export default function WorthBuyingPage({ topics, comparisons }: { topics: CarTopics; comparisons: PublishedComparison[] }) {
  const { car, isEv } = topics;
  const { name, model } = car;
  const slug = carIdToSlug(car.carId);
  const path = worthBuyingPath(car.carId);
  const rivals = comparisons.map((c) => (c.a.carId === car.carId ? c.b : c.a));
  const answer = shortAnswer(topics);
  const loves = topLoves(topics).slice(0, 4);
  const gripes = topComplaints(topics).slice(0, 4);
  // Strongest verdicts first, so a 6-of-6 area is never crowded out by a busier mixed one.
  const suits = phrases([...topLoves(topics)].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.matchingClaims - a.matchingClaims), 3);
  const price = priceRangeText(car.priceMin, car.priceMax);
  const crash = crashLine(car.carId, model);
  const h1 = `Is the ${name} worth buying?`;

  const faqs = [
    { q: `Is the ${name} worth buying?`, a: `${answer.headline} ${answer.detail}`.trim() },
    {
      q: `What do owners complain about most on the ${model}?`,
      a: gripes.length
        ? `The areas owners and experts complain about most are its ${joinList(gripes.slice(0, 3).map((f) => facetLabelInline(f.facet)))}.`
        : `Reviewers did not agree on any major problem area.`,
    },
    {
      q: `Who should buy the ${model}?`,
      a: suits.length ? `Going by its reviews, it suits ${joinList(suits)}.` : `It depends on how you drive; compare it with its rivals.`,
    },
    { q: `How safe is the ${model}?`, a: crash },
  ];

  const pageLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: h1,
    url: `${SITE_URL}${path}`,
    inLanguage: "en-IN",
    ...(car.updatedAt ? { dateModified: car.updatedAt } : {}),
    about: { "@type": "Car", name, brand: { "@type": "Brand", name: car.brand } },
    publisher: { "@type": "Organization", name: "CarDhoondo", url: SITE_URL },
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <main className="min-h-screen bg-paper">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([pageLd, faqLd]) }} />
      <GuideNav />

      <article className="mx-auto max-w-3xl px-6 py-12">
        <div className="page-band">
          <Breadcrumbs trail={[{ name: "Car reviews", href: "/cars" }, { name, href: `/cars/${slug}` }, { name: "Worth buying?" }]} />
          <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center sm:gap-6">
            <div>
            <p className="mt-6 font-display text-sm font-semibold text-accent-rust-soft">Owner verdict</p>
          <h1 className="mt-3 font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">{h1}</h1>
          <p className="mt-3 text-sm text-ink-faint">
            From {car.claimCount} remarks in {car.sourceCount} owner and expert reviews
            {car.updatedAt && (
              <>
                {" "}
                · Updated <time dateTime={car.updatedAt}>{formatLongDate(car.updatedAt)}</time>
              </>
            )}
          </p>
            </div>
            <CarPicture carId={car.carId} name={name} sizes="(min-width: 640px) 240px, 70vw" priority className="mx-auto mt-6 w-full max-w-[17rem] sm:mt-6" />
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-accent-rust/40 bg-paper-raised px-5 py-5">
          <p className="text-sm font-semibold text-ink-soft">Short answer</p>
          <p className="mt-1.5 font-display text-2xl font-bold leading-snug text-ink">{answer.headline}</p>
          <p className="mt-2 leading-relaxed text-ink-soft">{answer.detail}</p>
        </div>
        <OtherQuestions topics={topics} current="worth-buying" />

        <DecideCta
          question={`Is the ${model} right for me?`}
          title={`Find out if the ${model} is the right car for you`}
          sub={
            rivals.length > 0
              ? `"Worth buying" depends on how you drive. Answer a few quick questions and we'll check the ${model} against the ${joinList(rivals.slice(0, 2).map((r) => r.model))} for you.`
              : `"Worth buying" depends on how you drive. Add any other car you're considering, answer a few quick questions, and see which one suits you.`
          }
          carIds={[car.carId, ...rivals.slice(0, 2).map((r) => r.carId)]}
          button="Check if it suits me"
          via="car_worth_buying"
        />

        <Section title={`What owners love about the ${model}`}>
          {loves.map((f) => (
            <div key={f.facet} className="mt-6 first:mt-0">
              <h3 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-ink">
                {facetLabel(f.facet)} {f.score !== null && <Verdict score={f.score} />}
              </h3>
              <p className="mt-1 text-sm text-ink-faint">Praised in {f.matchingClaims} of {f.totalClaims} reviews that mentioned it.</p>
              {f.quotes[0] && <Quote q={f.quotes[0]} />}
            </div>
          ))}
          <p className="mt-6">
            <Link href={topicPath(car.carId, "pros")} className="font-semibold text-accent-rust-soft underline underline-offset-2">
              The full {model} pros and cons
            </Link>
          </p>
        </Section>

        {gripes.length > 0 && (
        <Section title={`What they complain about`}>
          {gripes.map((f) => (
            <div key={f.facet} className="mt-6 first:mt-0">
              <h3 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold text-ink">
                {facetLabel(f.facet)} {f.score !== null && <Verdict score={f.score} />}
              </h3>
              <p className="mt-1 text-sm text-ink-faint">Criticised in {f.matchingClaims} of {f.totalClaims} reviews that mentioned it.</p>
              {f.quotes[0] && <Quote q={f.quotes[0]} />}
            </div>
          ))}
          <p className="mt-6">
            <Link href={topicPath(car.carId, "problems")} className="font-semibold text-accent-rust-soft underline underline-offset-2">
              Every {model} problem owners report
            </Link>
          </p>
        </Section>
        )}

        <Section title="Who it suits, and who should skip it">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-paper-raised px-5 py-4">
              <p className="font-display font-bold text-ink">Good pick for</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {suits.map((s) => (
                  <li key={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-border bg-paper-raised px-5 py-4">
              <p className="font-display font-bold text-ink">Think twice if you need</p>
              {gripes.length === 0 && <p className="mt-2 text-sm">Reviewers did not agree on any major weak spot.</p>}
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {gripes.slice(0, 3).map((f) => (
                  <li key={f.facet}>
                    {facetLabel(f.facet)}
                    {f.score !== null ? ` (${f.score <= -0.2 ? "owners rate it poorly" : "mixed reviews"})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>

        <Section title="Price and safety">
          <p>
            {price ? `The ${name} costs ${price} ex-showroom.` : `Price not listed.`} The on-road price adds insurance, registration and
            often extras the dealer pushes.{" "}
            <Link href={`/quotation?car=${car.carId}`} className="font-semibold text-accent-rust-soft underline underline-offset-2">
              Check a dealer quote for hidden charges
            </Link>
            .
          </p>
          <p>Crash rating: {crash}</p>
        </Section>

        <Section title={`More on the ${model}`}>
          <ul className="grid gap-3 sm:grid-cols-2">
            <li>
              <CardLink href={`/cars/${slug}`} title={`${name} full review`} sub="Every rated area, with prices and engines" />
            </li>
            {availableTopics(topics).map((k) => (
              <li key={k}>
                <CardLink href={topicPath(car.carId, k)} title={topicLinkLabel(k, model, isEv)} sub={topicLinkSub(k, isEv)} />
              </li>
            ))}
            {comparisons.slice(0, 4).map((c) => (
              <li key={c.slug}>
                <CardLink
                  href={`/compare/${c.slug}`}
                  title={`${c.a.model} vs ${c.b.model}`}
                  sub={`Where the ${(c.a.carId === car.carId ? c.b : c.a).model} does better or worse`}
                />
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Not sure the right car is even on your list?">
          <p>
            Answer a few quick questions about your budget, family and roads, and we&rsquo;ll match you to the 2 or 3 cars with the
            strongest review evidence for the way you actually live.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/questionnaire/core-requirements"
              className="inline-flex items-center gap-2 rounded-lg bg-accent-rust px-6 py-3 text-sm font-semibold text-stage shadow-sm transition hover:brightness-105 active:scale-[0.98]"
            >
              Find my car <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Section>

        <Section title="Questions people ask">
          {faqs.map((f) => (
            <div key={f.q} className="mt-5 first:mt-0">
              <h3 className="font-display text-lg font-bold text-ink">{f.q}</h3>
              <p className="mt-1">{f.a}</p>
            </div>
          ))}
        </Section>

        <p className="mt-12 border-t border-border pt-6 text-xs leading-relaxed text-ink-faint">
          How this verdict is made: we collect what real owners and expert reviewers say in published video reviews and forum
          threads, tag each statement by topic and mark it positive or negative. The short answer counts how many rated areas
          reviewers are positive about; nothing on this page is written by AI or paid for by manufacturers or dealers.
        </p>
      </article>

      <GuideFooter />
    </main>
  );
}
