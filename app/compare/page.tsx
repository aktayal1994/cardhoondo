import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "../../components/Breadcrumbs";
import { GuideFooter, GuideNav } from "../../components/GuideLayout";
import { fetchPublishedComparisons, fetchPublishedTrios } from "../../lib/data/fetchComparisons";
import { priceRangeText } from "../../lib/cars/format";
import { pageMetadata } from "../../lib/seo";
import { POPULAR_COMPARISONS } from "../../lib/popularPages";

export const revalidate = 86400;

export const metadata: Metadata = pageMetadata({
  title: "Car Comparisons India: Owner Verdicts | CarDhoondo",
  description:
    "Creta vs Seltos, Nexon vs Brezza, Punch vs Exter and more. See where each car wins, based on what real owners and expert reviewers say.",
  path: "/compare",
});

export default async function ComparisonsIndex() {
  const [pairs, trios] = await Promise.all([fetchPublishedComparisons(), fetchPublishedTrios()]);
  const popular = POPULAR_COMPARISONS.map((c) => pairs.find((p) => p.slug === c.slug)).filter((p): p is (typeof pairs)[number] => !!p);

  return (
    <main className="min-h-screen bg-paper">
      <GuideNav />
      <article className="mx-auto max-w-3xl px-6 py-12">
        <div className="page-band">
        <Breadcrumbs trail={[{ name: "Comparisons" }]} />
        <h1 className="mt-6 font-display text-3xl font-bold text-balance text-ink sm:text-4xl">Car comparisons</h1>
        <p className="mt-4 text-lg leading-relaxed text-ink-soft">
          Stuck between two cars? Each comparison shows where one does better than the other, using what owners and expert
          reviewers actually said, summarised in our words. No sponsored picks.
        </p>
        </div>

        {popular.length > 0 && (
          <>
            <h2 className="mt-10 font-display text-2xl font-bold text-ink">Most read</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {popular.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/compare/${p.slug}`}
                    className="block h-full rounded-2xl border border-border bg-paper-raised px-4 py-3 transition hover:border-accent-rust/50"
                  >
                    <span className="font-display text-base font-bold text-ink">
                      {p.a.model} vs {p.b.model}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-faint">Where each one wins, in owners&rsquo; words</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {trios.length > 0 && (
          <>
            <h2 className="mt-10 font-display text-2xl font-bold text-ink">Three cars at once</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {trios.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/compare/${t.slug}`}
                    className="block h-full rounded-2xl border border-border bg-paper-raised px-4 py-3 transition hover:border-accent-rust/50"
                  >
                    <span className="font-display text-base font-bold text-ink">{t.cars.map((c) => c.model).join(" vs ")}</span>
                    <span className="mt-0.5 block text-xs text-ink-faint">Which one leads where</span>
                  </Link>
                </li>
              ))}
            </ul>
            <h2 className="mt-10 font-display text-2xl font-bold text-ink">Two cars, head to head</h2>
          </>
        )}

        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {pairs.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/compare/${p.slug}`}
                className="block h-full rounded-2xl border border-border bg-paper-raised px-4 py-3 transition hover:border-accent-rust/50"
              >
                <span className="font-display text-base font-bold text-ink">
                  {p.a.model} vs {p.b.model}
                </span>
                <span className="mt-0.5 block text-xs text-ink-faint">
                  {p.a.brand} {p.a.model}: {priceRangeText(p.a.priceMin, p.a.priceMax) ?? "price not listed"}
                </span>
                <span className="block text-xs text-ink-faint">
                  {p.b.brand} {p.b.model}: {priceRangeText(p.b.priceMin, p.b.priceMax) ?? "price not listed"}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-10 text-ink-soft">
          Want to look at one car in depth?{" "}
          <Link href="/cars" className="text-accent-rust-soft underline underline-offset-2">
            Browse all car reviews
          </Link>
          .
        </p>
      </article>
      <GuideFooter />
    </main>
  );
}
