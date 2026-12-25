import type { MetadataRoute } from "next";
import { SITE_URL, carIdToSlug } from "../lib/cars/featured";
import { fetchFeaturedCarSummaries } from "../lib/data/fetchCarPage";
import { fetchPublishedComparisons, fetchPublishedTrios } from "../lib/data/fetchComparisons";
import type { FeaturedCarSummary } from "../lib/data/fetchCarPage";
import { RANKED_GUIDES } from "../lib/guides/rankedGuides";
import { fetchTopicAvailability } from "../lib/data/fetchCarTopics";

// Real last-change dates only: a lastmod that is just "now" on every URL teaches
// Google to ignore the field. Guides carry the date of their last content edit;
// car pages carry the time their scores were last regenerated. Pages with no
// meaningful date (home, quotation, legal) leave it out.
const GUIDES: { slug: string; lastModified: string }[] = [
  { slug: "why-everyone-has-different-opinion", lastModified: "2026-08-23" },
  { slug: "petrol-diesel-or-cng", lastModified: "2026-08-23" },
  { slug: "manual-vs-automatic-india", lastModified: "2026-08-23" },
  { slug: "dealer-tricks-first-car", lastModified: "2026-09-26" },
  { slug: "what-indian-car-owners-complain-about", lastModified: "2026-11-24" },
  // Data-driven shortlists: dated by when the guide went live, since their
  // cars' own pages carry the daily score changes.
  ...RANKED_GUIDES.map((g) => ({ slug: g.slug, lastModified: g.updated ?? g.published })),
];

export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // No try/catch on purpose: if the database is down during a revalidation the
  // error keeps the previous sitemap (with all car URLs) live, instead of
  // caching a sitemap with every car page missing for a day.
  const cars: FeaturedCarSummary[] = await fetchFeaturedCarSummaries();
  const comparisons = await fetchPublishedComparisons();
  const topics = await fetchTopicAvailability();
  const trios = await fetchPublishedTrios();
  // A comparison changes whenever either car's scores are regenerated.
  const newer = (x: string | null, y: string | null) => (x && (!y || x > y) ? x : y);
  const newestCar = cars.reduce<string | null>((m, c) => (c.updatedAt && (!m || c.updatedAt > m) ? c.updatedAt : m), null);

  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/cars`, ...(newestCar ? { lastModified: newestCar } : {}), changeFrequency: "weekly", priority: 0.9 },
    ...cars.map((c) => ({
      url: `${SITE_URL}/cars/${carIdToSlug(c.carId)}`,
      ...(c.updatedAt ? { lastModified: c.updatedAt } : {}),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...topics.flatMap((t) =>
      t.topics.map((k) => ({
        url: `${SITE_URL}/cars/${carIdToSlug(t.carId)}/${k}`,
        ...(t.updatedAt ? { lastModified: t.updatedAt } : {}),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    ),
    ...topics
      .filter((t) => t.worthBuying)
      .map((t) => ({
        url: `${SITE_URL}/cars/${carIdToSlug(t.carId)}/worth-buying`,
        ...(t.updatedAt ? { lastModified: t.updatedAt } : {}),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    { url: `${SITE_URL}/compare`, ...(newestCar ? { lastModified: newestCar } : {}), changeFrequency: "weekly", priority: 0.8 },
    ...comparisons.map((c) => {
      const lastModified = newer(c.a.updatedAt, c.b.updatedAt);
      return {
        url: `${SITE_URL}/compare/${c.slug}`,
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      };
    }),
    ...trios.map((t) => {
      const lastModified = t.cars.reduce<string | null>((m, c) => newer(c.updatedAt, m), null);
      return {
        url: `${SITE_URL}/compare/${t.slug}`,
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: "monthly" as const,
        priority: 0.6,
      };
    }),
    { url: `${SITE_URL}/guides`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/quotation`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/decide`, changeFrequency: "monthly", priority: 0.8 },
    ...GUIDES.map((g) => ({
      url: `${SITE_URL}/guides/${g.slug}`,
      lastModified: g.lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
    { url: `${SITE_URL}/about`, lastModified: "2026-12-25", changeFrequency: "yearly", priority: 0.5 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
