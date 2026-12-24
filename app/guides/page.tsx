import type { Metadata } from "next";
import { pageMetadata, withBrand } from "../../lib/seo";
import Link from "next/link";
import Breadcrumbs from "../../components/Breadcrumbs";
import { GuideFooter, GuideNav } from "../../components/GuideLayout";
import { RANKED_GUIDES } from "../../lib/guides/rankedGuides";

const TITLE = "Car Buying Guides for India";
const DESCRIPTION =
  "Straight answers to what Indian car buyers get stuck on: fuel type, transmission, dealer tactics and why everyone's advice conflicts. No sponsored picks.";

export const metadata: Metadata = pageMetadata({ title: withBrand(TITLE), description: DESCRIPTION, path: "/guides" });

const WRITTEN_GUIDES = [
  {
    href: "/guides/what-indian-car-owners-complain-about",
    eyebrow: "CarDhoondo study",
    title: "What Indian Car Owners Complain About",
    dek: "We read 636 owner and expert reviews of 87 cars. What owners complain about, what experts miss, and how brands compare on service.",
  },
  {
    href: "/guides/why-everyone-has-different-opinion",
    eyebrow: "Decision paralysis",
    title: "Why Does Everyone Have a Different Opinion on Which Car to Buy?",
    dek: "Asked chacha, asked colleagues, watched 15 YouTube videos. Here's why the advice always conflicts.",
  },
  {
    href: "/guides/petrol-diesel-or-cng",
    eyebrow: "Fuel type",
    title: "Petrol, Diesel or CNG? How to Actually Decide in 2026",
    dek: "The real running-cost math, and why the right fuel type depends on your mileage, not a general ranking.",
  },
  {
    href: "/guides/manual-vs-automatic-india",
    eyebrow: "Transmission",
    title: "Manual or Automatic for Indian Traffic? The Honest Answer",
    dek: "AMT, CVT, torque-converter, DCT: they're not the same, and the right one depends on your commute.",
  },
  {
    href: "/guides/dealer-tricks-first-car",
    eyebrow: "Before you sign",
    title: "5 Car Dealer Tricks First-Time Buyers in India Should Know",
    dek: "The variant ladder, the quote with hidden line items, EMI framing, and what to actually check before you sign.",
  },
];

// The data-driven shortlists go first: they answer the questions people actually ask.
// The owner complaints study leads: it is the page we most want people to cite.
const GUIDES = [
  WRITTEN_GUIDES[0],
  ...RANKED_GUIDES.map((g) => ({ href: `/guides/${g.slug}`, eyebrow: g.eyebrow, title: g.indexTitle, dek: g.indexDek })),
  ...WRITTEN_GUIDES.slice(1),
];

export default function GuidesIndexPage() {
  return (
    <main className="min-h-screen bg-paper">
      <GuideNav />

      <div className="mx-auto max-w-[1100px] px-4 py-14 sm:px-8">
        <div className="page-band [--band-pull:3.5rem]">
        <Breadcrumbs trail={[{ name: "Guides" }]} />
        <h1 className="mt-5 font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">{TITLE}</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-soft">{DESCRIPTION}</p>
        </div>

        {/* First guide (our own study) leads; the rest are a scannable grid. */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((g, i) => (
            <Link
              key={g.href}
              href={g.href}
              className={`group flex flex-col rounded-2xl p-6 transition ${
                i === 0 ? "bg-stage sm:col-span-2 sm:p-9 lg:col-span-3" : "bg-wash hover:bg-charcoal-700"
              }`}
            >
              <p className="text-sm font-semibold text-accent-rust-soft">{g.eyebrow}</p>
              <h2 className={`mt-1.5 font-display font-extrabold leading-snug tracking-[-0.02em] text-ink group-hover:underline ${i === 0 ? "text-[28px] sm:text-4xl" : "text-xl"}`}>
                {g.title}
              </h2>
              <p className={`mt-2 leading-relaxed text-ink-soft ${i === 0 ? "max-w-[60ch] text-lg" : "text-[15px]"}`}>{g.dek}</p>
            </Link>
          ))}
        </div>
      </div>
      <GuideFooter />
    </main>
  );
}
