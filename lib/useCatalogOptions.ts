"use client";

import { useCallback, useEffect, useState } from "react";
import type { CatalogOptionRow } from "./data/fetchCatalogOptions";
import type { QuestionnaireAnswers } from "./scoring/questionnaireWeights";
import { passesStructuralFilters } from "./scoring/recommend";
import type { CatalogVariant } from "./scoring/types";

/** Light catalog for the questionnaire (budget count, brands-to-skip list).
 * Fetched once per page load and shared. Null while loading or on error,
 * so callers must work without it. */
let cache: Promise<CatalogOptionRow[] | null> | null = null;

function load(): Promise<CatalogOptionRow[] | null> {
  if (!cache) {
    cache = fetch("/api/catalog-options")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && Array.isArray(j.rows) && j.rows.length > 0 ? (j.rows as CatalogOptionRow[]) : null))
      .catch(() => null)
      .then((rows) => {
        // Never remember a failure, so the next caller (or a retry) asks again.
        if (!rows) cache = null;
        return rows;
      });
  }
  return cache;
}

export function useCatalogOptions(): CatalogOptionRow[] | null {
  return useCatalogLoad().rows;
}

/** Same data, for a screen that can't work without it: tells "still loading"
 * apart from "failed" and offers a retry. */
export function useCatalogLoad(): { rows: CatalogOptionRow[] | null; failed: boolean; retry: () => void } {
  const [rows, setRows] = useState<CatalogOptionRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    load().then((r) => {
      if (!live) return;
      setRows(r);
      setFailed(!r);
    });
    return () => {
      live = false;
    };
  }, [attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { rows, failed, retry };
}

function asVariant(row: CatalogOptionRow): CatalogVariant {
  return {
    car_id: row.car_id,
    brand: row.brand,
    car_model: "",
    variant_id: "",
    url: null,
    on_road_price: row.price,
    ex_showroom_price: null,
    seating_capacity: row.seats,
    fuel_type: row.fuel,
    drive_type: null,
    spec_sections: { "Engine & Transmission": { "Transmission Type": row.trans } },
  } as CatalogVariant;
}

/** Rows that pass the same hard filters the recommender uses, for the
 * answers given so far. Brand vetoes are left out on purpose. */
export function matchingRows(rows: CatalogOptionRow[], answers: QuestionnaireAnswers): CatalogOptionRow[] {
  const { q_brand_avoid: _skip, ...rest } = answers;
  return rows.filter((r) => passesStructuralFilters(asVariant(r), rest).ok);
}

export function countCars(rows: CatalogOptionRow[]): number {
  return new Set(rows.map((r) => r.car_id)).size;
}
