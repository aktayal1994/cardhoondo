import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GuideFooter, GuideNav } from "../components/GuideLayout";

export const metadata: Metadata = {
  title: { absolute: "Page not found | CarDhoondo" },
  description: "This page doesn't exist or has moved.",
  robots: { index: false, follow: true },
};

const LINKS = [
  { href: "/cars", title: "Car reviews", sub: "What owners really say" },
  { href: "/compare", title: "Compare two cars", sub: "Head to head, honestly" },
  { href: "/guides", title: "Buying guides", sub: "First car? Start here" },
  { href: "/quotation", title: "Check my quote", sub: "See where you can save" },
];

/** Shown for any address that doesn't exist (status stays 404). */
export default function NotFound() {
  return (
    <main className="min-h-screen bg-paper">
      <GuideNav />
      <div className="mx-auto max-w-2xl px-6 py-16 sm:py-24">
        <h1 className="font-display text-[32px] font-extrabold leading-[1.12] tracking-[-0.025em] text-balance text-ink sm:text-[44px]">We couldn&rsquo;t find that page</h1>
        <p className="mt-3 text-lg leading-relaxed text-ink-soft">
          The link may be old or mistyped. Here is where most people go next.
        </p>
        <Link
          href="/questionnaire/core-requirements"
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-accent-rust px-6 py-3 text-[15px] font-semibold text-stage transition hover:brightness-105"
        >
          Find my car <ArrowRight className="h-4 w-4" strokeWidth={2.25} />
        </Link>
        <ul className="mt-10 grid gap-3 sm:grid-cols-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="block rounded-2xl border border-border p-4 transition hover:border-accent-rust/50">
                <span className="block font-semibold text-ink">{l.title}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">{l.sub}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <GuideFooter />
    </main>
  );
}
