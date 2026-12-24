"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Any page that crashes shows this instead of a blank or default error screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="font-display text-2xl font-bold text-ink">Something went wrong on our side</h1>
      <p className="mt-2 text-ink-soft">Your answers are safe. Please try again in a moment.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-lg bg-accent-rust px-7 py-3 text-sm font-semibold text-stage transition hover:brightness-110"
      >
        Try again
      </button>
      <p className="mt-4">
        <Link href="/" className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink">
          Back to home
        </Link>
      </p>
    </main>
  );
}
