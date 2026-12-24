import { createClient } from "@supabase/supabase-js";

const DB_TIMEOUT_MS = 25_000;

/**
 * Server-side Supabase client for API routes (uses the service-role key, so
 * it bypasses RLS -- see supabase/schema.sql's policies section for what
 * that means for reads/writes). Never import this into client components;
 * the service role key must never reach the browser.
 */
export function getSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY -- see .env.example.",
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false },
    // The database is small and can stall when many pages refresh at once
    // (23 Dec 2026: every request hung with no answer). Give up after a while
    // so the visitor gets a "try again" instead of an endless spinner.
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(DB_TIMEOUT_MS);
        return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
      },
    },
  });
}
