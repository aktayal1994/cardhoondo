import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "../../components/Breadcrumbs";
import { GuideFooter } from "../../components/GuideLayout";
import SiteHeader from "../../components/SiteHeader";
import { aboutPageJsonLd } from "../../lib/brand";
import { pageMetadata } from "../../lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "About CarDhoondo: who runs it and how it works",
  description:
    "Car Dhoondo is run by Aakash Tayal from Gurugram. How we pick cars, where our information comes from, and why no dealer pays to be on your list.",
  path: "/about",
});

const linkClass = "text-accent-rust underline underline-offset-2";

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-paper">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPageJsonLd) }}
      />
      <SiteHeader />
      <article className="mx-auto max-w-[44rem] px-5 py-12 sm:px-6">
        <div className="page-band">
          <Breadcrumbs trail={[{ name: "About" }]} />
          <h1 className="mt-6 font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">
            About Car Dhoondo
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">
            An independent website that helps people in India choose the right car, using what owners and expert
            reviewers have said about it.
          </p>
        </div>

        <div className="prose-guide mt-10">
          <h2>Why it exists</h2>
          <p>
            Buying a car should be exciting. For most people it turns into weeks of conflicting advice from family,
            colleagues, videos and showrooms. Car Dhoondo was started in 2026 to help buyers through that whole
            journey with unbiased advice, from choosing the car to checking the dealer&apos;s quote.
          </p>
          <p>It is built for first and second-time buyers who are tired of the noise.</p>

          <h2 id="founder">Who runs it</h2>
          <p>
            Car Dhoondo is run by Aakash Tayal, from Gurugram, Haryana. It is a small, early-stage project with no
            outside funding, and it is not yet a registered company. Aakash is also the person who answers if you
            write in with a question or a correction.
          </p>

          <h2>How we choose cars for you</h2>
          <ul>
            <li>
              <strong>We go through the reviews.</strong> So far that means more than 1,000 video reviews from owners
              and experts, covering more than 80 cars.
            </li>
            <li>
              <strong>We sort each remark by topic,</strong> such as mileage, ride comfort, build quality and service
              cost. We keep the complaints as well as the praise.
            </li>
            <li>
              <strong>We match that to your answers.</strong> You tell us your budget, family size, daily drive and
              priorities, and we suggest 2 or 3 cars with the reasons for each.
            </li>
          </ul>
          <p>
            We use AI to help read and sort the reviews, and to write the short summary you see with your results. The
            ranking itself is calculated from your answers, the review evidence and the car&apos;s specifications. We
            put reviewers&apos; remarks in our own words instead of copying them.
          </p>

          <h2>How we stay independent</h2>
          <p>
            We take no commission from dealers or car makers for recommending a car, and we show no sponsored results.
            Nobody can pay to be on your shortlist or to move up it.
          </p>
          <p>
            The site is free to use. Once we are bigger, we may earn a small, clearly disclosed referral fee on things
            like a loan or insurance you choose to buy afterwards. It will never affect which car we recommend.
          </p>

          <h2>What we don&apos;t know</h2>
          <p>
            Some cars are new, or have few owner reviews. When we don&apos;t have enough to go on, we say so instead of
            guessing. Prices and features also change, so please confirm them with the dealer before you pay.
          </p>

          <h2>Contact us</h2>
          <p>
            Spotted a mistake, or have a question? Email{" "}
            <a href="mailto:mycardhoondo@gmail.com" className={linkClass}>
              mycardhoondo@gmail.com
            </a>
            . You can also find us on{" "}
            <a href="https://www.crunchbase.com/organization/car-dhoondo" rel="noopener" target="_blank" className={linkClass}>
              Crunchbase
            </a>
            . How we handle your data is in our{" "}
            <Link href="/privacy" className={linkClass}>
              privacy policy
            </Link>
            .
          </p>
        </div>

        <div className="mt-12 flex flex-wrap gap-3">
          <Link href="/questionnaire/core-requirements" className="rd-btn">
            Find my car
          </Link>
          <Link
            href="/cars"
            className="inline-flex items-center rounded-lg border border-border px-5 py-3 font-semibold text-ink transition hover:bg-wash"
          >
            Read car reviews
          </Link>
        </div>
      </article>
      <GuideFooter />
    </main>
  );
}
