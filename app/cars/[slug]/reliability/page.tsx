import { carPreviewImage } from "../../../../lib/cars/carPictures";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { topicPath } from "../../../../components/CarTopicPage";
import ReliabilityPage from "../../../../components/ReliabilityPage";
import { carIdToSlug, slugToCarId } from "../../../../lib/cars/featured";
import { reliabilityDescription, topicTitle } from "../../../../lib/cars/seo";
import { facetLabelInline } from "../../../../lib/cars/labels";
import { fetchCarTopics, fetchTopicAvailability, type TopicKind } from "../../../../lib/data/fetchCarTopics";
import { fetchPublishedComparisons } from "../../../../lib/data/fetchComparisons";
import { pageMetadata } from "../../../../lib/seo";

/** /cars/<slug>/reliability: see components/ReliabilityPage.tsx. 404 unless the car clears the owner-evidence bar. */
const KIND: TopicKind = "reliability";
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  const avail = await fetchTopicAvailability();
  return avail.filter((a) => a.topics.includes(KIND)).map((a) => ({ slug: carIdToSlug(a.carId) }));
}

type Params = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const carId = slugToCarId(slug);
  if (!carId) return null;
  const avail = await fetchTopicAvailability();
  if (!avail.some((a) => a.carId === carId && a.topics.includes(KIND))) return null;
  return fetchCarTopics(carId);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const t = await load(slug);
  if (!t || !t.reliability) return {};
  const r = t.reliability;
  const complaints = r.groups
    .flatMap((g) => g.facets)
    .filter((f) => f.negative >= 2)
    .sort((a, b) => b.negative - a.negative)
    .map((f) => facetLabelInline(f.facet));
  return pageMetadata({
    title: topicTitle(KIND, t.car.name, t.car.model, t.isEv, r.ownerClaims),
    description: reliabilityDescription(t.car.model, r.ownerClaims, r.sourceCount, complaints),
    path: topicPath(t.car.carId, KIND),
    type: "article",
    image: carPreviewImage(t.car.carId, t.car.name),
  });
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  const t = await load(slug);
  if (!t || !t.reliability) notFound();
  const comparisons = (await fetchPublishedComparisons()).filter((c) => c.a.carId === t.car.carId || c.b.carId === t.car.carId);
  return <ReliabilityPage topics={t} comparisons={comparisons} />;
}
