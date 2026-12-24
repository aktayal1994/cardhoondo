import CarPicture, { PictureNote } from "../../components/CarPicture";
import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "../../components/Breadcrumbs";
import { GuideFooter, GuideNav } from "../../components/GuideLayout";
import { BRAND_LOGOS } from "../../lib/brandLogos";
import { fetchFeaturedCarSummaries } from "../../lib/data/fetchCarPage";
import { fetchPublishedComparisons } from "../../lib/data/fetchComparisons";
import { carIdToSlug, displayBrand } from "../../lib/cars/featured";
import { fuelLabel, priceRangeText } from "../../lib/cars/format";
import { pageMetadata, withBrand } from "../../lib/seo";

export const revalidate = 86400;

const TITLE = "Car Reviews India: Honest Reviews From Real Owners";
const DESCRIPTION =
  "Car reviews built from what real owners and expert reviewers say: strengths, common complaints, prices and engines. No sponsored picks.";

export const metadata: Metadata = pageMetadata({ title: withBrand(TITLE), description: DESCRIPTION, path: "/cars" });

const FUEL_ORDER = ["Petrol", "Diesel", "CNG", "Hybrid", "Electric"];

/** "Petrol, Diesel, CNG" in a fixed order, so cards read consistently. */
function fuelList(fuels: string[]): string {
  const labels = Array.from(new Set(fuels.map((f) => fuelLabel(f))));
  const rank = (l: string) => (FUEL_ORDER.indexOf(l) === -1 ? 99 : FUEL_ORDER.indexOf(l));
  return labels.sort((a, b) => rank(a) - rank(b)).join(", ");
}

function brandAnchor(brand: string): string {
  return brand.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export default async function CarsIndexPage() {
  const [cars, comparisons] = await Promise.all([fetchFeaturedCarSummaries(), fetchPublishedComparisons()]);
  const byBrand = new Map<string, typeof cars>();
  for (const c of [...cars].sort((a, b) => a.name.localeCompare(b.name))) {
    const brand = displayBrand(c.brand);
    byBrand.set(brand, [...(byBrand.get(brand) ?? []), c]);
  }

  return (
    <main className="min-h-screen bg-paper">
      <GuideNav />
      <div className="mx-auto max-w-[1100px] px-4 py-12 sm:px-8">
        <div className="page-band">
        <Breadcrumbs trail={[{ name: "Car reviews" }]} />
        <h1 className="mt-5 max-w-[18ch] font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">{TITLE}</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">
          Reviews of {cars.length} cars sold in India, each built from what real owners and expert reviewers say: strengths,
          common complaints, prices and engine options. No sponsored picks.
        </p>
        </div>

        {comparisons.length > 0 && (
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            Deciding between two?{" "}
            {comparisons.slice(0, 4).map((c, i) => (
              <span key={c.slug}>
                {i > 0 && ", "}
                <Link href={`/compare/${c.slug}`} className="text-accent-rust-soft underline underline-offset-2">
                  {c.a.model} vs {c.b.model}
                </Link>
              </span>
            ))}
            {" or "}
            <Link href="/compare" className="text-accent-rust-soft underline underline-offset-2">
              see all {comparisons.length} comparisons
            </Link>
            .
          </p>
        )}

        <p className="mt-4 text-sm text-ink-faint">Prices are ex-showroom.</p>

        <nav aria-label="Jump to a brand" className="mt-6 flex flex-wrap gap-2">
          {[...byBrand.keys()]
            .sort((a, b) => a.localeCompare(b))
            .map((brand) => (
              <a
                key={brand}
                href={`#${brandAnchor(brand)}`}
                className="rounded-full border border-border px-3 py-1.5 text-sm font-semibold text-ink transition hover:border-denim"
              >
                {brand} <span className="text-ink-faint">({byBrand.get(brand)!.length})</span>
              </a>
            ))}
        </nav>

        {[...byBrand.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([brand, list]) => (
            <section key={brand} id={brandAnchor(brand)} className="mt-12 scroll-mt-24">
              <h2 className="flex items-center gap-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">
                {BRAND_LOGOS[brand] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={BRAND_LOGOS[brand]} alt="" className="h-9 w-11 object-contain" loading="lazy" />
                )}
                {brand} car reviews
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((c) => {
                  return (
                    <li key={c.carId}>
                      <Link
                        href={`/cars/${carIdToSlug(c.carId)}`}
                        className="group flex h-full items-center justify-between gap-3 rounded-2xl bg-wash p-5 transition hover:bg-charcoal-700"
                      >
                        <span className="min-w-0">
                          <h3 className="font-display text-lg font-bold leading-snug text-ink group-hover:underline">{c.name} review</h3>
                          <span className="mt-1 block text-[15px] text-ink-soft">
                            {priceRangeText(c.priceMin, c.priceMax) ?? "Price not listed"}
                          </span>
                          <span className="mt-1 block text-sm text-ink-faint">
                            {[fuelList(c.fuels), `${c.sourceCount} reviews read`].filter(Boolean).join(", ")}
                          </span>
                        </span>
                        <CarPicture carId={c.carId} name="" sizes="140px" className="w-[42%] max-w-[140px] shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

        <PictureNote className="mt-8" />

        <section className="mt-14 rounded-2xl border border-border bg-stage p-8 text-center">
          <h2 className="font-display text-xl font-bold text-stage-ink">Not sure which of these fits you?</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stage-ink-soft">
            Answer 12 quick questions about how you drive and live, and get 2&ndash;3 cars matched to you, each backed by real
            review evidence.
          </p>
          <Link
            href="/questionnaire/core-requirements"
            className="mt-5 inline-flex rounded-lg bg-accent-rust px-6 py-3 text-sm font-semibold text-stage shadow-sm transition hover:brightness-105 active:scale-[0.98]"
          >
            Find my car
          </Link>
        </section>
      </div>
      <GuideFooter />
    </main>
  );
}
