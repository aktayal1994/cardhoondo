import CarPicture from "../../../components/CarPicture";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { carCutout, carOgImage } from "../../../lib/cars/carPictures";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Breadcrumbs from "../../../components/Breadcrumbs";
import DecideCta from "../../../components/DecideCta";
import { GuideFooter, GuideNav } from "../../../components/GuideLayout";
import { fetchCarPageData, fetchFeaturedCarSummaries } from "../../../lib/data/fetchCarPage";
import { fetchPublishedComparisons, fetchPublishedTrios } from "../../../lib/data/fetchComparisons";
import { guideRanksForCar } from "../../../lib/guides/guidePicks";
import { availableTopics, fetchCarTopics, hasWorthBuying, type CarTopics } from "../../../lib/data/fetchCarTopics";
import { topicLinkLabel, topicPath } from "../../../components/CarTopicPage";
import type { CarFacetSummary, CarPageData, FeaturedCarSummary } from "../../../lib/data/fetchCarPage";
import { SITE_URL, carIdToSlug, slugToCarId } from "../../../lib/cars/featured";
import { capitalize, formatLakh, formatLongDate, fuelLabel, joinList, priceRangeText } from "../../../lib/cars/format";
import { carPageDescription, carPageTitle } from "../../../lib/cars/seo";
import { pageMetadata } from "../../../lib/seo";
import { facetLabel, facetLabelInline, themeLabel } from "../../../lib/cars/labels";
import { verdictPhrase, verdictTone } from "../../../lib/verdict";

/**
 * Public review page for one popular car: what owners and experts say, drawn
 * only from the claims already in the database (no new data, no AI text).
 * A car has a page only when its review data clears isPublishable(); the
 * published list is computed from the database and cached for a day.
 * dynamicParams stays on so a car that becomes publishable after the deploy
 * gets its page on the next revalidation instead of 404ing while already
 * listed in /cars and the sitemap; any slug not in the list is a 404.
 */
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  const cars = await fetchFeaturedCarSummaries();
  return cars.map((c) => ({ slug: carIdToSlug(c.carId) }));
}

/** car_id for a slug that has a published page, else null (no per-car query for junk slugs). */
async function publishedCarId(slug: string): Promise<string | null> {
  const carId = slugToCarId(slug);
  if (!carId) return null;
  const cars = await fetchFeaturedCarSummaries();
  return cars.some((c) => c.carId === carId) ? carId : null;
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const carId = await publishedCarId(slug);
  const data = carId ? await fetchCarPageData(carId) : null;
  if (!data) return {};

  const title = carPageTitle(data.name, data.model);
  const description = carPageDescription(
    data.name,
    data.sourceCount,
    priceRangeText(data.priceMin, data.priceMax),
    data.likes.slice(0, 2).map((f) => facetLabelInline(f.facet)),
    data.shortfalls.filter((f) => f.score < 0).slice(0, 2).map((f) => facetLabelInline(f.facet)),
  );
  const og = carOgImage(data.carId);
  return pageMetadata({
    title,
    description,
    path: `/cars/${slug}`,
    type: "article",
    ...(og ? { image: { url: og.src, width: og.width, height: og.height, alt: `${data.name} (illustration)` } } : {}),
  });
}

export default async function CarPage({ params }: Params) {
  const { slug } = await params;
  const carId = await publishedCarId(slug);
  if (!carId) notFound();
  const [data, featured, allComparisons, guideRanks, topics] = await Promise.all([
    fetchCarPageData(carId),
    fetchFeaturedCarSummaries(),
    fetchPublishedComparisons(),
    guideRanksForCar(carId),
    fetchCarTopics(carId),
  ]);
  const trios = (await fetchPublishedTrios()).filter((t) => t.cars.some((c) => c.carId === carId));
  const topicKinds = topics ? availableTopics(topics) : [];
  if (!data) notFound();

  const { name } = data;
  const picture = carCutout(data.carId);
  const price = priceRangeText(data.priceMin, data.priceMax);
  const fuels = uniq(data.powertrains.map((p) => p.fuel).filter((f): f is string => !!f).map(fuelLabel));
  const gearboxes = uniq(data.powertrains.map((p) => p.transmission).filter((t): t is string => !!t).map(capitalize));
  const topLikes = data.likes.slice(0, 3).map((f) => facetLabelInline(f.facet));
  const topComplaints = data.shortfalls.filter((f) => f.score < 0).slice(0, 3).map((f) => facetLabelInline(f.facet));
  const related = pickRelated(data, featured);
  const comparisons = allComparisons.filter((c) => c.a.carId === data.carId || c.b.carId === data.carId);

  const faqs = buildFaqs(data, { price, fuels, gearboxes, topLikes, topComplaints }, topics, comparisons[0] ? (comparisons[0].a.carId === data.carId ? comparisons[0].b.model : comparisons[0].a.model) : null);

  const pageLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${name} review India: owner and expert verdict`,
    url: `${SITE_URL}/cars/${slug}`,
    inLanguage: "en-IN",
    ...(carOgImage(data.carId) ? { image: `${SITE_URL}${carOgImage(data.carId)!.src}` } : {}),
    ...(data.updatedAt ? { dateModified: data.updatedAt } : {}),
    about: { "@type": "Car", name, brand: { "@type": "Brand", name: data.brand } },
    publisher: { "@type": "Organization", name: "CarDhoondo", url: SITE_URL },
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  const themes = groupByTheme(data.facets);

  return (
    <main className="min-h-screen bg-paper">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([pageLd, faqLd]) }} />
      <GuideNav />

      <article className="mx-auto max-w-[1100px] px-4 py-12 sm:px-8">
        <div className="page-band">
        <Breadcrumbs trail={[{ name: "Car reviews", href: "/cars" }, { name }]} />

        <div className={picture ? "sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] sm:items-center sm:gap-6" : undefined}>
        <div>
        <p className="mt-6 font-display text-sm font-semibold text-accent-rust-soft">{data.brand} review</p>
        <h1 className="mt-3 font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">
          {name} review: what owners and experts say
        </h1>
        <p className="mt-3 text-sm text-ink-faint">
          Based on {data.claimCount} statements from {data.sourceCount} owner and expert reviews
          {data.updatedAt && (
            <>
              {" "}
              · Updated <time dateTime={data.updatedAt}>{formatLongDate(data.updatedAt)}</time>
            </>
          )}
        </p>
        </div>

        {picture && (
          <figure className="relative mx-auto mt-8 max-w-[22rem] sm:mt-6 sm:max-w-none">
            {/* soft ground shadow so the cut-out car sits on the band instead of floating */}
            <div aria-hidden className="absolute inset-x-[8%] bottom-[2%] h-[14%] rounded-[50%] bg-denim/25 blur-md" />
            <Image
              src={picture.src}
              width={picture.width}
              height={picture.height}
              alt={`${name}, front three-quarter view (illustration)`}
              priority
              sizes="(min-width: 640px) 340px, 90vw"
              className="relative h-auto w-full"
            />
            <figcaption className="mt-1 text-right text-[11px] text-ink-faint">Illustration</figcaption>
          </figure>
        )}
        </div>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-14">
        <aside className="hidden lg:order-2 lg:block">
          <div className="sticky top-28 rounded-2xl bg-wash p-6">
            <p className="text-lg font-extrabold tracking-[-0.02em] text-ink">{name}</p>
            {price && <p className="mt-1 text-[15px] text-ink-soft">{price} ex-showroom</p>}
            <nav aria-label="On this page" className="mt-5 flex flex-col gap-2.5 border-t border-charcoal-600 pt-5 text-[15px] font-semibold text-ink">
              {[
                ["#price", "Price and engines", true] as const,
                ["#likes", "What people like", data.likes.length > 0] as const,
                ["#falls-short", "Where it falls short", data.shortfalls.length > 0] as const,
                ["#ratings", "Ratings by area", true] as const,
                ["#faqs", "FAQs", true] as const,
              ]
                .filter(([, , show]) => show)
                .map(([href, label]) => (
                  <a key={href} href={href} className="underline-offset-4 hover:underline">
                    {label}
                  </a>
                ))}
            </nav>
            {data.onSale && (
              <Link href={`/decide?cars=${data.carId}&via=car_page`} className="rd-btn rd-btn-sm mt-6 w-full">
                Is it right for me?
              </Link>
            )}
          </div>
        </aside>
        <div className="min-w-0 lg:order-1">
        {data.onSale && (
          <DecideCta
            question={`Is the ${data.model} right for me?`}
            title={`Find out if the ${data.model} is the right car for you`}
            sub={
              comparisons.length > 0
                ? `Answer a few quick questions and we'll check the ${data.model} against the ${joinList(
                    comparisons.slice(0, 2).map((c) => (c.a.carId === data.carId ? c.b : c.a).model),
                  )} for you.`
                : "Add any other car you're considering, answer a few quick questions, and see which one suits you."
            }
            carIds={[data.carId, ...comparisons.slice(0, 2).map((c) => (c.a.carId === data.carId ? c.b : c.a).carId)]}
            button="Check if it suits me"
            via="car_page"
          />
        )}

        {!data.onSale && (
          <p className="mt-6 rounded-2xl border border-accent-rust/40 px-5 py-4 text-ink-soft">
            <strong className="text-ink">The {name} is no longer sold new in India.</strong> These reviews are still useful if
            you are looking at a used one, but CarDhoondo won&apos;t recommend it and the prices below are its last listed prices.
          </p>
        )}

        <p className="mt-6 text-lg leading-relaxed text-ink-soft">
          {price ? (
            <>
              The {name} {data.onSale ? "costs" : "last cost"} {price} ex-showroom in India
              {data.variantCount ? ` across ${data.variantCount} variants` : ""}
              {fuels.length ? `, sold with ${joinList(fuels.map(inlineFuel))} ${fuels.length === 1 && fuels[0] === "Electric" ? "powertrain" : "powertrains"}` : ""}.{" "}
            </>
          ) : null}
          {topLikes.length > 0 ? (
            <>
              Reviewers are most positive about its {joinList(topLikes)}
              {topComplaints.length > 0 ? `, and most critical of its ${joinList(topComplaints)}` : ""}.
            </>
          ) : topComplaints.length > 0 ? (
            <>Reviewers are most critical of its {joinList(topComplaints)}.</>
          ) : null}{" "}
          Here is the full picture, with what reviewers said summarised in our words.
        </p>

        {topicKinds.length > 0 && (
          <nav aria-label={`More on the ${data.model}`} className="mt-6 flex flex-wrap gap-2">
            {topics && hasWorthBuying(topics) && (
              <Link
                href={`/cars/${carIdToSlug(data.carId)}/worth-buying`}
                className="rounded-full border-2 border-border bg-paper px-4 py-2 text-[15px] font-semibold text-ink transition hover:border-denim"
              >
                Is the {data.model} worth buying?
              </Link>
            )}
            {topicKinds.map((k) => (
              <Link
                key={k}
                href={topicPath(data.carId, k)}
                className="rounded-full border-2 border-border bg-paper px-4 py-2 text-[15px] font-semibold text-ink transition hover:border-denim"
              >
                {topicLinkLabel(k, data.model, topics!.isEv)}
              </Link>
            ))}
          </nav>
        )}

        <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">
          <Fact label="Ex-showroom price" value={price ?? "Not listed"} />
          <Fact label="Variants" value={data.variantCount ? String(data.variantCount) : "n/a"} />
          <Fact label="Fuel" value={fuels.join(", ") || "n/a"} />
          <Fact label="Seating" value={data.seating.join(", ") || "n/a"} />
        </dl>

        <Section id="price" title={`${name} price and engine options in India`}>
          {price ? (
            <p>
              Ex-showroom prices run from {formatLakh(data.priceMin)} to {formatLakh(data.priceMax)}. On-road prices depend on your
              city, so check them before you commit.
            </p>
          ) : null}
          {data.powertrains.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[520px] text-left text-sm">
                <caption className="sr-only">{name} engine and gearbox options</caption>
                <thead className="bg-wash text-sm text-ink-soft">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Fuel</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Gearbox</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Engine</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Power / torque</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-ink-soft">
                  {data.powertrains.map((p, i) => (
                    <tr key={i}>
                      <td className="px-4 py-3 text-ink">{fuelLabel(p.fuel ?? "")}</td>
                      <td className="px-4 py-3">
                        {capitalize(p.transmission ?? "")}
                        {p.gearbox ? ` (${p.gearbox})` : ""}
                      </td>
                      <td className="px-4 py-3">{[p.engine, p.displacement].filter(Boolean).join(", ")}</td>
                      <td className="px-4 py-3">{[p.power, p.torque].filter(Boolean).join(" / ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4">
            Got a dealer quote for the {name}?{" "}
            <Link href={`/quotation?car=${data.carId}`} className="text-accent-rust-soft underline underline-offset-2">
              Check it for hidden charges
            </Link>
            .
          </p>
        </Section>

        {data.likes.length > 0 && (
          <Section id="likes" title={`What owners and experts like about the ${name}`}>
            {data.likes.map((f) => (
              <FacetBlock key={f.facet} f={f} />
            ))}
          </Section>
        )}

        {data.shortfalls.length > 0 && (
          <Section id="falls-short" title={`Where the ${name} falls short`}>
            <p>
              Not every point below is a serious flaw. Some are mixed opinions where reviewers disagreed, and the label says which.
            </p>
            {data.shortfalls.map((f) => (
              <FacetBlock key={f.facet} f={f} />
            ))}
          </Section>
        )}

        <Section id="ratings" title={`${name} ratings by area`}>
          <p>Every area where we have at least two reviews, with the overall verdict.</p>
          {themes.map(([theme, items]) => (
            <div key={theme} className="mt-5">
              <h3 className="font-display text-lg font-bold text-ink">{themeLabel(theme)}</h3>
              <ul className="mt-2 divide-y divide-border rounded-2xl border border-border">
                {items.map((f) => (
                  <li key={f.facet} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className="text-ink">{facetLabel(f.facet)}</span>
                    <span className="flex items-center gap-3">
                      <span className="text-xs text-ink-faint">
                        {f.claimCount} {f.claimCount === 1 ? "review" : "reviews"}
                      </span>
                      <Verdict score={f.score} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Section>

        <Section title={`Is the ${name} right for you?`}>
          <p>
            A car that reviewers love can still be wrong for your roads, family and budget. Answer a few quick questions about how you
            actually drive and live, and we&rsquo;ll match you to the cars with the strongest evidence behind them.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/questionnaire/core-requirements"
              className="inline-flex items-center gap-2 rounded-lg bg-accent-rust px-6 py-3 text-sm font-semibold text-stage shadow-sm transition hover:brightness-105 active:scale-[0.98]"
            >
              Find my car <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={`/quotation?car=${data.carId}`}
              className="inline-flex items-center gap-2 rounded-xl border border-border px-6 py-3 text-sm font-semibold text-ink transition hover:border-accent-rust/50"
            >
              Check a {name} dealer quote
            </Link>
          </div>
        </Section>

        <Section id="faqs" title={`${name} FAQs`}>
          {faqs.map((f) => (
            <div key={f.q} className="mt-5 first:mt-0">
              <h3 className="font-display text-lg font-bold text-ink">{f.q}</h3>
              <p className="mt-1">{f.a}</p>
            </div>
          ))}
        </Section>

        {guideRanks.length > 0 && (
          <Section title={`Where the ${data.model} ranks in our shortlists`}>
            <p>
              These lists are ranked on the same owner and expert reviews, for one kind of buyer each. Nobody pays for a place.
            </p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {guideRanks.map((g) => (
                <li key={g.slug}>
                  <Link
                    href={`/guides/${g.slug}`}
                    className="block rounded-2xl bg-wash px-5 py-4 transition hover:bg-charcoal-700"
                  >
                    <span className="font-display text-base font-bold text-ink">{g.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-faint">
                      The {data.model} is number {g.rank} on this list
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(comparisons.length > 0 || trios.length > 0) && (
          <Section title={`Compare the ${data.model}`}>
            <ul className="grid gap-3 sm:grid-cols-2">
              {comparisons.map((c) => {
                const other = c.a.carId === data.carId ? c.b : c.a;
                return (
                  <li key={c.slug}>
                    <Link
                      href={`/compare/${c.slug}`}
                      className="block rounded-2xl bg-wash px-5 py-4 transition hover:bg-charcoal-700"
                    >
                      <span className="font-display text-base font-bold text-ink">
                        {c.a.model} vs {c.b.model}
                      </span>
                      <span className="mt-0.5 block text-sm text-ink-faint">See where the {other.model} does better or worse</span>
                    </Link>
                  </li>
                );
              })}
              {trios.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/compare/${t.slug}`}
                    className="block rounded-2xl bg-wash px-5 py-4 transition hover:bg-charcoal-700"
                  >
                    <span className="font-display text-base font-bold text-ink">{t.cars.map((c) => c.model).join(" vs ")}</span>
                    <span className="mt-0.5 block text-sm text-ink-faint">Three cars side by side</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {related.length > 0 && (
          <Section title="More car reviews">
            <ul className="grid gap-3 sm:grid-cols-2">
              {related.map((c) => (
                <li key={c.carId}>
                  <Link
                    href={`/cars/${carIdToSlug(c.carId)}`}
                    className="flex h-full items-center justify-between gap-3 rounded-2xl bg-wash px-5 py-4 transition hover:bg-charcoal-700"
                  >
                    <span className="min-w-0">
                      <span className="block font-display text-base font-bold text-ink">{c.name} review</span>
                      <span className="mt-0.5 block text-sm text-ink-faint">{priceRangeText(c.priceMin, c.priceMax) ?? ""}</span>
                    </span>
                    <CarPicture carId={c.carId} name="" sizes="110px" className="w-[110px] shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <p className="mt-12 border-t border-border pt-6 text-xs leading-relaxed text-ink-faint">
          How this page is made: we collect what real owners and expert reviewers say in published video reviews, tag each statement
          by topic (for example ride comfort or service cost) and score how positive or negative it is. Nothing here is paid for
          by manufacturers or dealers, and no result is sponsored. Prices come from CarDekho and can change; confirm with a dealer.
          Read more in{" "}
          <Link href="/guides/why-everyone-has-different-opinion" className="underline underline-offset-2">
            why car advice conflicts
          </Link>
          .
        </p>
        </div>
        </div>
      </article>

      <GuideFooter />
    </main>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-24">
      <h2 className="font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.025em] text-balance text-ink sm:text-[32px]">{title}</h2>
      <div className="mt-4 text-[17px] leading-relaxed text-ink-soft [&_p]:mb-3 [&_p]:max-w-[68ch]">{children}</div>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-paper-raised px-4 py-3">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Verdict({ score }: { score: number }) {
  const tone = verdictTone(score);
  const cls =
    tone === "positive"
      ? "bg-positive-bg text-positive"
      : tone === "negative"
        ? "bg-negative-bg text-negative"
        : "bg-neutral-verdict-bg text-neutral-verdict";
  return <span className={`whitespace-nowrap rounded-full px-3 py-1 text-[13px] font-semibold ${cls}`}>{verdictPhrase(score)}</span>;
}

function FacetBlock({ f }: { f: CarFacetSummary }) {
  return (
    <div className="mt-6 first:mt-4">
      <h3 className="font-display text-lg font-bold text-ink">{facetLabel(f.facet)}</h3>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
        <Verdict score={f.score} />
        <span className="text-ink-faint">
          based on {f.claimCount} {f.claimCount === 1 ? "review" : "reviews"}
        </span>
      </p>
      {f.quote && (
        <blockquote className="mt-3 rounded-2xl bg-wash px-5 py-4 text-ink-soft">
          <p>{f.quote.text}</p>
          <footer className="mt-1 text-sm text-ink-faint">
            {f.quote.sourceType === "ownership" ? "Owner review" : "Expert review"}
            {f.quote.sourceTitle ? (
              <>
                {" · "}
                {f.quote.url ? (
                  <a href={f.quote.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                    {f.quote.sourceTitle}
                  </a>
                ) : (
                  f.quote.sourceTitle
                )}
              </>
            ) : null}
          </footer>
        </blockquote>
      )}
    </div>
  );
}

function buildFaqs(
  data: CarPageData,
  x: { price: string | null; fuels: string[]; gearboxes: string[]; topLikes: string[]; topComplaints: string[] },
  topics: CarTopics | null,
  rival: string | null,
): { q: string; a: string }[] {
  const { name, model } = data;
  const faqs: { q: string; a: string }[] = [];
  if (x.price) {
    faqs.push({
      q: `How much does the ${name} cost in India?`,
      a: `The ${name} costs ${x.price} ex-showroom${data.variantCount ? ` across ${data.variantCount} variants` : ""}. On-road price depends on your city, so ask a dealer or use our dealer quote check to see what a quote should look like.`,
    });
  }
  if (x.fuels.length) {
    faqs.push({
      q: `Which engine and gearbox options does the ${name} have?`,
      a: `The ${name} is sold with ${joinList(x.fuels.map(inlineFuel))} powertrains and ${joinList(x.gearboxes.map((g) => g.toLowerCase()))} gearboxes. The table above lists every engine and gearbox combination.`,
    });
  }
  if (x.topLikes.length) {
    faqs.push({
      q: `What do owners like most about the ${name}?`,
      a: `Owners and experts are most positive about the ${name}'s ${joinList(x.topLikes)}.`,
    });
  }
  if (x.topComplaints.length) {
    faqs.push({
      q: `What are the common complaints about the ${name}?`,
      a: `The most common criticism is about the ${name}'s ${joinList(x.topComplaints)}. Check the full list above to see how strongly reviewers agree.`,
    });
  }
  // Question-style searches seen in Search Console (Nov 2026): "is <car> worth
  // the price", "what mileage does <car> deliver", "strengths and weaknesses
  // of <car>", "how many people can sit in <car>". Answered from the page's own data.
  if (x.price && x.topLikes.length) {
    const weak = x.topComplaints.length ? `its ${joinList(x.topComplaints)}` : null;
    faqs.push({
      q: `Is the ${name} worth the price?`,
      a: `At ${x.price} ex-showroom, owners and experts rate the ${model} best for its ${joinList(x.topLikes)}${weak ? ` and criticise ${weak}` : ""}. It is worth it if those strengths matter more to you${weak ? " than those complaints" : ""}${rival ? `. Many buyers also look at the ${rival}, so compare the two before you decide` : ""}.`,
    });
  }
  if (x.topLikes.length && x.topComplaints.length) {
    faqs.push({
      q: `What are the strengths and weaknesses of the ${name}?`,
      a: `Strengths, according to owners and experts: ${joinList(x.topLikes)}. Weaknesses: ${joinList(x.topComplaints)}. The pros and problems pages for the ${model} list every remark, summarised in our words.`,
    });
  }
  const mileage = topics?.mileage;
  if (mileage) {
    const sample = mileage.groups.flatMap((g) => g.quotes).find((q) => /\d/.test(q.text) && q.text.length <= 160);
    faqs.push({
      q: topics!.isEv ? `What is the real range of the ${name}?` : `What mileage does the ${name} really give?`,
      a: `We have ${mileage.quoteCount} real-world ${topics!.isEv ? "range" : "mileage"} reports from owners and testers${sample ? `. One ${sample.sourceType === "ownership" ? "owner" : "reviewer"}${sample.version ? ` (${sample.version})` : ""} report, in our words: ${sample.text.replace(/[.]+$/, "")}` : ""}. The ${model} real ${topics!.isEv ? "range" : "mileage"} page lists them all by ${topics!.isEv ? "version" : "fuel"}, city and highway.`,
    });
  }
  // Catalog seating is text like "5" or "5, 7"; keep the distinct numbers.
  const seatNums = uniq(data.seating.flatMap((v) => v.split(/[^0-9]+/)).filter(Boolean)).sort((p, q) => Number(p) - Number(q));
  if (seatNums.length) {
    faqs.push({
      q: `How many people can sit in the ${name}?`,
      a: `The ${model} seats ${seatNums.join(" or ")}${seatNums.length > 1 ? ", depending on the variant" : ""}. Reviewers' verdicts on its back seat room are in the ratings above.`,
    });
  }
  faqs.push({
    q: `Is the ${name} the right car for me?`,
    a: `It depends on how you drive and live. Answer CarDhoondo's quick questions and we will match you to the cars with the strongest review evidence for your situation.`,
  });
  return faqs;
}

function groupByTheme(facets: CarFacetSummary[]): [string, CarFacetSummary[]][] {
  const map = new Map<string, CarFacetSummary[]>();
  for (const f of facets) (map.get(f.theme) ?? map.set(f.theme, []).get(f.theme)!).push(f);
  return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
}

/** Up to two siblings from the same brand, then rivals from other brands at
 * the nearest starting price (what a shopper cross-shops), six in all. */
function pickRelated(data: CarPageData, all: FeaturedCarSummary[]): FeaturedCarSummary[] {
  const base = data.priceMin ?? 0;
  const byPrice = (a: FeaturedCarSummary, b: FeaturedCarSummary) =>
    Math.abs((a.priceMin ?? 0) - base) - Math.abs((b.priceMin ?? 0) - base);
  const others = all.filter((c) => c.carId !== data.carId);
  const sameBrand = others.filter((c) => c.brand === data.brand).sort(byPrice).slice(0, 2);
  const rivals = others.filter((c) => c.brand !== data.brand).sort(byPrice);
  return [...sameBrand, ...rivals].slice(0, 6);
}

function inlineFuel(fuel: string): string {
  return fuel === "CNG" ? fuel : fuel.toLowerCase();
}

function uniq<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}
