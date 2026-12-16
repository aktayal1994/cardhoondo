/**
 * Cars that have one of our own illustrations (made by scripts/car_pictures.py,
 * marketing charter 4F). Two files per car in public/cars/:
 *   <slug>-cutout.webp  the car alone on a transparent background, shown in the
 *                       title band of /cars/<slug> (900px wide)
 *   <slug>.webp         the car on its light studio background, 1200x800, used
 *                       only as the link-preview (og) image
 * Add a car here only after its picture has been checked by eye; the numbers
 * are the cut-out's pixel size.
 */
const CUTOUT_SIZES: Record<string, { width: number; height: number }> = {
  maruti_swift: { width: 900, height: 442 },
  hyundai_creta: { width: 900, height: 464 },
  maruti_ertiga: { width: 900, height: 507 },
};

export type CarPicture = { src: string; width: number; height: number };

const slugOf = (carId: string) => carId.replace(/_/g, "-");

/** The car's transparent cut-out for the page, or null when it has none yet. */
export function carCutout(carId: string): CarPicture | null {
  const size = CUTOUT_SIZES[carId];
  return size ? { src: `/cars/${slugOf(carId)}-cutout.webp`, ...size } : null;
}

/** The 1200x800 studio picture for link previews, or null. */
export function carOgImage(carId: string): CarPicture | null {
  return CUTOUT_SIZES[carId] ? { src: `/cars/${slugOf(carId)}.webp`, width: 1200, height: 800 } : null;
}
