import CarPicture from "./CarPicture";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Breadcrumbs from "./Breadcrumbs";
import DecideCta from "./DecideCta";
import { CardLink, OtherQuestions, Quote, Section, Verdict, topicLinkLabel, topicLinkSub, topicPath } from "./CarTopicPage";
import { GuideFooter, GuideNav } from "./GuideLayout";
import { SITE_URL, carIdToSlug } from "../lib/cars/featured";
import { formatLongDate, joinList } from "../lib/cars/format";
import { facetLabel, facetLabelInline } from "../lib/cars/labels";
import { availableTopics, hasWorthBuying } from "../lib/data/fetchCarTopics";
import type { CarTopics, ReliabilityFacet, ReliabilityGroupKey } from "../lib/data/fetchCarTopics";
import type { PublishedComparison } from "../lib/data/fetchComparisons";

/**
 * /cars/<slug>/reliability: how the car holds up (breakdowns, engine and
 * gearbox, electricals, wear), what servicing costs, and how service centres
 * treat owners. Both sides of every area, owners first, in our own words.
 * Only for cars with enough owner remarks (see fetchCarTopics.ts). Opens and
 * ends on the product.
 */

const GROUP: Record<ReliabilityGroupKey, { title: string; sub: string; noun: string }> = {
  reliability: {
    title: "Breakdowns and problems",
    sub: "Engine and gearbox, electricals, breakdowns and how the car holds up over time.",
    noun: "reliability",
  },
  service_cost: {
    title: "Service and running costs",
    sub: "What routine servicing and spare parts cost owners, and whether parts are easy to get.",
    noun: "service costs",
  },
  after_sales_dealer: {
    title: "Service centre experience",
    sub: "How service centres handled owners: staff, honesty on bills, warranty claims and waiting time.",
    noun: "service experience",
  },
};

/** Plain-language lean of a set of remarks; null when too few to say. */
function lean(positive: number, negative: number): { text: string; tone: "positive" | "negative" | "neutral" } | null {
  const n = positive + negative;
  if (n < 3) return null;
  const share = positive / n;
  if (share >= 0.65) return { text: "Mostly good", tone: "positive" };
  if (share <= 0.35) return { text: "Mostly bad", tone: "negative" };
  return { text: "Mixed", tone: "neutral" };
}

export function reliabilityAnswer(t: CarTopics): string {
  const r = t.reliability!;
  const { model } = t.car;
  const core = r.groups.find((g) => g.key === "reliability");
  const l = core ? lean(core.positive, core.negative) : null;
  const worst = (core?.facets ?? []).filter((f) => f.negative >= 2).sort((a, b) => b.negative - a.negative)[0];
  if (!l) return `Too few owners have reported on the ${model}'s reliability yet to call it either way.`;
  if (l.tone === "positive")
    return `Mostly yes. Owners report few breakdowns or serious faults with the ${model}${worst ? `; the complaint that comes up most is ${facetLabelInline(worst.facet)}` : ""}.`;
  if (l.tone === "negative")
    return `Owners raise more reliability complaints than praise for the ${model}${worst ? `, mostly about ${facetLabelInline(worst.facet)}` : ""}. Read what they report before you buy.`;
  return `Mixed. Many owners have had no trouble with the ${model}, but others report problems${worst ? `, mostly with ${facetLabelInline(worst.facet)}` : ""}.`;
}

export default function ReliabilityPage({ topics, comparisons }: { topics: CarTopics; comparisons: PublishedComparison[] }) {
  const { car, isEv } = topics;
  const r = topics.reliability!;
  const { name, model } = car;
  const slug = carIdToSlug(car.carId);
  const path = topicPath(car.carId, "reliability");
  const rivals = comparisons.map((c) => (c.a.carId === car.carId ? c.b : c.a));
  const siblings = availableTopics(topics).filter((k) => k !== "reliability");
  const h1 = `${name} reliability: breakdowns, servicing and long-term ownership`;
  const answer = reliabilityAnswer(topics);
  const faqs = buildFaqs(topics, answer);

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
          <Breadcrumbs trail={[{ name: "Car reviews", href: "/cars" }, { name, href: `/cars/${slug}` }, { name: "Reliability" }]} />
          <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_240px] sm:items-center sm:gap-6">
            <div>
            <p className="mt-6 font-display text-sm font-semibold text-accent-rust-soft">
            Owner reliability reports
          </p>
          <h1 className="mt-3 font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">{h1}</h1>
          <p className="mt-3 text-sm text-ink-faint">
            From {r.totalClaims} remarks in {r.sourceCount} reviews, {r.ownerClaims} of them by owners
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

        <div className="mt-6 rounded-2xl border border-border bg-paper-raised px-5 py-4">
          <p className="text-sm font-semibold text-ink-soft">Is the {model} reliable?</p>
          <p className="mt-1 text-lg font-semibold leading-snug text-ink">{answer}</p>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            {r.groups.map((g) => {
              const l = lean(g.positive, g.negative);
              return (
                <li key={g.key}>
                  <a href={`#${g.key}`} className="font-medium text-ink underline-offset-2 hover:underline">
                    {GROUP[g.key].title}
                  </a>
                  <span className="mt-0.5 block">
                    <Lean l={l} /> <span className="text-xs text-ink-faint">{g.positive} good, {g.negative} bad</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <OtherQuestions topics={topics} current="reliability" />

        <p className="mt-6 text-lg leading-relaxed text-ink-soft">
          Of {r.totalClaims} remarks on how the {model} holds up, what it costs to keep and how service centres treat owners,{" "}
          {r.positive} are positive and {r.negative} negative. Below is what owners and experts said, summarised in our words, with
          both sides of each area and owners first. Where an owner said how long they have had the car, it is shown under the
          remark, because a car that is fine at 10,000 km can still develop problems at 60,000.
        </p>

        {car.onSale ? (
          <DecideCta
            question={`Is the ${model} right for me?`}
            title={`Find out if the ${model} is the right car for you`}
            sub={
              rivals.length > 0
                ? `Reliability is one part of the answer. Answer a few quick questions and we'll check the ${model} against the ${joinList(rivals.slice(0, 2).map((x) => x.model))} for you.`
                : `Reliability is one part of the answer. Add any other car you're considering, answer a few quick questions, and see which one suits you.`
            }
            carIds={[car.carId, ...rivals.slice(0, 2).map((x) => x.carId)]}
            button="Check if it suits me"
            via="car_reliability"
          />
        ) : (
          <p className="mt-6 rounded-2xl border border-accent-rust/40 px-5 py-4 text-ink-soft">
            <strong className="text-ink">The {name} is no longer sold new in India.</strong> These reports still help if you are
            looking at a used one.
          </p>
        )}

        {r.groups.map((g) => (
          <section key={g.key} id={g.key} className="mt-14 scroll-mt-24">
            <h2 className="font-display text-3xl font-bold text-ink">{GROUP[g.key].title}</h2>
            <p className="mt-2 text-sm text-ink-faint">{GROUP[g.key].sub}</p>
            {g.facets.map((f) => (
              <FacetBlock key={f.facet} f={f} />
            ))}
          </section>
        ))}

        <p className="mt-8 rounded-2xl border border-border bg-paper-raised px-5 py-4 text-sm leading-relaxed text-ink-soft">
          Owner reviews cover only the years people have had the car so far, and a few loud problems get talked about more than
          many quiet good experiences. Treat this as what real owners went through, not a guarantee either way. Before you buy,
          ask the dealer what the warranty covers and for how long.
        </p>

        <Section title={`More on the ${model}`}>
          <ul className="grid gap-3 sm:grid-cols-2">
            <li>
              <CardLink href={`/cars/${slug}`} title={`${name} full review`} sub="Every rated area, with prices and engines" />
            </li>
            {hasWorthBuying(topics) && (
              <li>
                <CardLink href={`/cars/${slug}/worth-buying`} title={`Is the ${model} worth buying?`} sub="Short answer, who it suits and who should skip it" />
              </li>
            )}
            {siblings.map((k) => (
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

        <Section title={`Is the ${model} right for you?`}>
          <p>
            A reliable car can still be the wrong car for your roads, family and budget. Answer a few quick questions and
            we&rsquo;ll match you to the cars with the strongest review evidence for the way you actually live.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/questionnaire/core-requirements"
              className="inline-flex items-center gap-2 rounded-lg bg-accent-rust px-6 py-3 text-sm font-semibold text-stage shadow-sm transition hover:brightness-105 active:scale-[0.98]"
            >
              Find my car <ArrowRight className="h-4 w-4" />
            </Link>
            {car.onSale && (
              <Link
                href={`/decide?cars=${car.carId}&via=car_reliability`}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-ink transition hover:border-accent-rust/50"
              >
                Compare the {model} with other cars
              </Link>
            )}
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
          How this page is made: we collect what real owners and expert reviewers say in published video reviews and forum
          threads, tag each statement by topic and mark it positive or negative. Each remark is summarised in our own words (from
          Hindi where the review was in Hindi) and linked to the moment in the video, so you can hear the original. Nothing here
          is paid for by manufacturers or dealers.
        </p>
      </article>

      <GuideFooter />
    </main>
  );
}

function Lean({ l }: { l: ReturnType<typeof lean> }) {
  if (!l) return <span className="text-xs text-ink-faint">Too few remarks</span>;
  const cls =
    l.tone === "positive"
      ? "bg-positive-bg text-positive"
      : l.tone === "negative"
        ? "bg-negative-bg text-negative"
        : "bg-neutral-verdict-bg text-neutral-verdict";
  return <span className={`whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold ${cls}`}>{l.text}</span>;
}

function FacetBlock({ f }: { f: ReliabilityFacet }) {
  const parts = [
    f.positive ? `${f.positive} happy` : null,
    f.negative ? `${f.negative} unhappy` : null,
  ].filter(Boolean);
  return (
    <div id={f.facet} className="mt-10 scroll-mt-24">
      <h3 className="font-display text-2xl font-bold text-ink">{facetLabel(f.facet)}</h3>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-faint">
        <span>
          {f.totalClaims} {f.totalClaims === 1 ? "remark" : "remarks"}
          {parts.length ? ` (${parts.join(", ")})` : ""}, {f.ownerClaims} from owners.
        </span>
        {f.score !== null && (
          <span className="flex items-center gap-1.5">
            Overall: <Verdict score={f.score} />
          </span>
        )}
      </p>
      <div className="mt-2">
        {f.quotes.map((q, i) => (
          <Quote key={i} q={q} showTone />
        ))}
      </div>
    </div>
  );
}

function buildFaqs(t: CarTopics, answer: string): { q: string; a: string }[] {
  const r = t.reliability!;
  const { model, name } = t.car;
  const faqs: { q: string; a: string }[] = [{ q: `Is the ${name} reliable?`, a: answer }];
  const cost = r.groups.find((g) => g.key === "service_cost");
  const costLean = cost ? lean(cost.positive, cost.negative) : null;
  if (cost && costLean) {
    faqs.push({
      q: `Is the ${model} expensive to maintain?`,
      a:
        costLean.tone === "positive"
          ? `Most owners who talked about it find the ${model}'s servicing and parts reasonably priced (${cost.positive} positive, ${cost.negative} negative remarks).`
          : costLean.tone === "negative"
            ? `Owners more often complain about the ${model}'s service or parts costs than praise them (${cost.negative} negative, ${cost.positive} positive remarks).`
            : `Owners are split on the ${model}'s service and parts costs (${cost.positive} positive, ${cost.negative} negative remarks).`,
    });
  }
  const dealer = r.groups.find((g) => g.key === "after_sales_dealer");
  const dealerLean = dealer ? lean(dealer.positive, dealer.negative) : null;
  if (dealer && dealerLean) {
    faqs.push({
      q: `How is the ${model} service centre experience?`,
      a: `${dealerLean.text}, going by ${dealer.positive + dealer.negative} owner and expert remarks on staff, billing, warranty claims and waiting time. It varies a lot from one service centre to another, so ask local owners about yours.`,
    });
  }
  faqs.push({
    q: `Should I buy the ${model}?`,
    a: `It depends on how you drive and live. Answer CarDhoondo's quick questions and we will match you to the cars with the strongest review evidence for your situation, or compare the ${model} with the other cars you are considering.`,
  });
  return faqs;
}
