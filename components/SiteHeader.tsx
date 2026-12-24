"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AccountMenu from "./AccountMenu";
import MobileMenu from "./MobileMenu";

/**
 * The one top bar for the whole site (Dec 2026; there used to be four copies
 * with different links, and none at all on results).
 * `onStart`: the home page passes its handler so its analytics keep working;
 * elsewhere "Find my car" is a plain link. `account` shows the sign-in entry.
 */
const LINKS = [
  { href: "/cars", label: "Car reviews" },
  { href: "/decide", label: "Compare my cars" },
  { href: "/quotation", label: "Check my quote" },
  { href: "/guides", label: "Guides" },
  { href: "/#about", label: "About" },
];

export function Brandmark({ className = "text-ink" }: { className?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <Image src="/cardhoondo-icon.png" alt="" width={237} height={237} priority className="h-8 w-8" />
      <span className={`text-[19px] font-bold tracking-tight ${className}`}>CarDhoondo</span>
    </span>
  );
}

export default function SiteHeader({
  onStart,
  account = false,
}: {
  onStart?: (location: string) => void;
  account?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-paper">
      <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-5 sm:h-[72px] sm:px-8">
        <Link href="/" aria-label="CarDhoondo home">
          <Brandmark />
        </Link>
        <nav aria-label="Main links" className="hidden items-center gap-1 text-[15px] font-medium lg:flex">
          {LINKS.map((l) => {
            const here = !l.href.includes("#") && pathname.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={here ? "page" : undefined}
                className={`rounded-xl px-3.5 py-2 transition hover:bg-wash hover:text-ink ${here ? "bg-wash text-ink" : "text-ink-soft"}`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-1 sm:gap-3">
          {account && <AccountMenu />}
          <span className="hidden sm:block">
            {onStart ? (
              <button type="button" onClick={() => onStart("nav")} className="rd-btn rd-btn-sm">
                Find my car
              </button>
            ) : (
              <Link href="/questionnaire/core-requirements" className="rd-btn rd-btn-sm">
                Find my car
              </Link>
            )}
          </span>
          <MobileMenu onStart={onStart} />
        </div>
      </div>
    </header>
  );
}
