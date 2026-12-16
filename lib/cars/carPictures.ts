/**
 * Cars that have one of our own illustrations in public/cars/<slug>.webp
 * (1200x800, made by scripts/car_pictures.py, marketing charter 4F).
 * Add a car id here only after its picture has been checked by eye.
 */
const CARS_WITH_PICTURE = new Set<string>(["maruti_swift", "hyundai_creta", "maruti_ertiga"]);

export const CAR_PICTURE_SIZE = { width: 1200, height: 800 } as const;

/** Site-relative path of the car's illustration, or null when it has none yet. */
export function carPicturePath(carId: string): string | null {
  return CARS_WITH_PICTURE.has(carId) ? `/cars/${carId.replace(/_/g, "-")}.webp` : null;
}
