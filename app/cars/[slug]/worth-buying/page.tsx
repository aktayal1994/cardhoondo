import { carPreviewImage } from "../../../../lib/cars/carPictures";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import WorthBuyingPage, { worthBuyingPath } from "../../../../components/WorthBuyingPage";
import { carIdToSlug, slugToCarId } from "../../../../lib/cars/featured";
import { worthBuyingDescription, worthBuyingTitle } from "../../../../lib/cars/seo";
import { facetLabelInline } from "../../../../lib/cars/labels";
import { fetchCarTopics, fetchTopicAvailability } from "../../../../lib/data/fetchCarTopics";
import { fetchPublishedComparisons } from "../../../../lib/data/fetchComparisons";
import { pageMetadata } from "../../../../lib/seo";

/** /cars/<slug>/worth-buying: see components/WorthBuyingPage.tsx. 404 unless hasWorthBuying(). */
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  const avail = await fetchTopicAvailability();
  return avail.filter((a) => a.worthBuying).map((a) => ({ slug: carIdToSlug(a.carId) }));
}

type Params = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const carId = slugToCarId(slug);
  if (!carId) return null;
  const avail = await fetchTopicAvailability();
  if (!avail.some((a) => a.carId === carId && a.worthBuying)) return null;
  return fetchCarTopics(carId);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const t = await load(slug);
  if (!t) return {};
  const likes = (t.pros ?? []).filter((f) => f.score === null || f.score >= 0.2).slice(0, 2).map((f) => facetLabelInline(f.facet));
  const gripes = (t.problems ?? []).filter((f) => f.score === null || f.score < 0.2).slice(0, 2).map((f) => facetLabelInline(f.facet));
  return pageMetadata({
    title: worthBuyingTitle(t.car.name, t.car.model),
    description: worthBuyingDescription(t.car.model, likes, gripes, t.car.sourceCount),
    path: worthBuyingPath(t.car.carId),
    type: "article",
    image: carPreviewImage(t.car.carId, t.car.name),
  });
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  const t = await load(slug);
  if (!t) notFound();
  const comparisons = (await fetchPublishedComparisons()).filter((c) => c.a.carId === t.car.carId || c.b.carId === t.car.carId);
  return <WorthBuyingPage topics={t} comparisons={comparisons} />;
}
