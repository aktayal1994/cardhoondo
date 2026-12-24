/**
 * Cars that have one of our own illustrations (made by scripts/car_pictures.py,
 * exported by scripts/car_pictures_export.py, which writes this size table;
 * marketing charter 4F). Two files per car in public/cars/:
 *   <slug>-cutout.webp  the car alone on a transparent background (900px wide),
 *                       shown wherever a car appears (components/CarPicture.tsx)
 *   <slug>.webp         the car on its light studio background, 1200x800, used
 *                       only as the link-preview (og) image
 * Add a car here only after its picture has been checked by eye; the numbers
 * are the cut-out's pixel size.
 */
const CUTOUT_SIZES: Record<string, { width: number; height: number }> = {
  byd_atto_3: { width: 900, height: 511 },
  byd_emax_7: { width: 900, height: 424 },
  citroen_basalt: { width: 900, height: 444 },
  citroen_c3_aircross: { width: 900, height: 518 },
  citroen_c3x: { width: 900, height: 537 },
  force_gurkha: { width: 900, height: 703 },
  force_gurkha_5_door: { width: 900, height: 697 },
  honda_alpha: { width: 900, height: 402 },
  honda_amaze: { width: 900, height: 393 },
  honda_city: { width: 900, height: 414 },
  honda_elevate: { width: 900, height: 478 },
  hyundai_alcazar: { width: 900, height: 442 },
  hyundai_aura: { width: 900, height: 438 },
  hyundai_bayon: { width: 900, height: 420 },
  hyundai_creta: { width: 900, height: 464 },
  hyundai_creta_electric: { width: 900, height: 489 },
  hyundai_exter: { width: 900, height: 463 },
  hyundai_grand_i10_nios: { width: 900, height: 448 },
  hyundai_i20: { width: 900, height: 424 },
  hyundai_venue: { width: 900, height: 454 },
  hyundai_venue_n_line: { width: 900, height: 454 },
  hyundai_verna: { width: 900, height: 354 },
  jeep_compass: { width: 900, height: 507 },
  jeep_meridian: { width: 900, height: 416 },
  kia_carens: { width: 900, height: 458 },
  kia_carens_clavis: { width: 900, height: 449 },
  kia_carens_clavis_ev: { width: 900, height: 495 },
  kia_seltos: { width: 900, height: 464 },
  kia_sonet: { width: 900, height: 456 },
  kia_sorento: { width: 900, height: 427 },
  kia_syros: { width: 900, height: 482 },
  kia_syros_ev: { width: 900, height: 438 },
  mahindra_be6: { width: 900, height: 406 },
  mahindra_bolero: { width: 900, height: 527 },
  mahindra_bolero_neo: { width: 900, height: 585 },
  mahindra_bolero_neo_plus: { width: 900, height: 710 },
  mahindra_marazzo: { width: 900, height: 454 },
  mahindra_scorpio_classic: { width: 900, height: 607 },
  mahindra_scorpio_n: { width: 900, height: 475 },
  mahindra_thar: { width: 900, height: 508 },
  mahindra_thar_roxx: { width: 900, height: 480 },
  mahindra_xev_9e: { width: 900, height: 446 },
  mahindra_xev_9s: { width: 900, height: 459 },
  mahindra_xuv400_ev: { width: 900, height: 539 },
  mahindra_xuv_3xo: { width: 900, height: 556 },
  mahindra_xuv_3xo_ev: { width: 900, height: 498 },
  mahindra_xuv_7xo: { width: 900, height: 454 },
  maruti_alto_k10: { width: 900, height: 515 },
  maruti_baleno: { width: 900, height: 458 },
  maruti_brezza: { width: 900, height: 464 },
  maruti_celerio: { width: 900, height: 641 },
  maruti_dzire: { width: 900, height: 446 },
  maruti_e_vitara: { width: 900, height: 471 },
  maruti_ertiga: { width: 900, height: 507 },
  maruti_fronx: { width: 900, height: 474 },
  maruti_grand_vitara: { width: 900, height: 493 },
  maruti_jimny: { width: 900, height: 601 },
  maruti_s_presso: { width: 900, height: 607 },
  maruti_swift: { width: 900, height: 443 },
  maruti_victoris: { width: 900, height: 506 },
  maruti_wagon_r: { width: 900, height: 550 },
  maruti_xl6: { width: 900, height: 498 },
  mg_astor: { width: 900, height: 554 },
  mg_comet_ev: { width: 900, height: 608 },
  mg_hector: { width: 900, height: 484 },
  mg_hector_plus: { width: 900, height: 542 },
  mg_hector_tomahawk_ev: { width: 900, height: 472 },
  mg_hector_tomahawk_phev: { width: 900, height: 408 },
  mg_windsor_ev: { width: 900, height: 492 },
  mg_zs_ev: { width: 900, height: 450 },
  nissan_gravite: { width: 900, height: 450 },
  nissan_magnite: { width: 900, height: 486 },
  nissan_tekton: { width: 900, height: 452 },
  renault_duster: { width: 900, height: 441 },
  renault_kiger: { width: 900, height: 490 },
  renault_kwid: { width: 900, height: 602 },
  renault_triber: { width: 900, height: 555 },
  skoda_kodiaq: { width: 900, height: 424 },
  skoda_kushaq: { width: 900, height: 428 },
  skoda_kylaq: { width: 900, height: 485 },
  skoda_slavia: { width: 900, height: 423 },
  tata_aeris: { width: 900, height: 432 },
  tata_altroz: { width: 900, height: 475 },
  tata_curvv: { width: 900, height: 490 },
  tata_curvv_ev: { width: 900, height: 420 },
  tata_harrier: { width: 900, height: 495 },
  tata_harrier_ev: { width: 900, height: 482 },
  tata_nexon: { width: 900, height: 504 },
  tata_nexon_ev: { width: 900, height: 608 },
  tata_punch: { width: 900, height: 510 },
  tata_punch_ev: { width: 900, height: 519 },
  tata_safari: { width: 900, height: 489 },
  tata_sierra: { width: 900, height: 500 },
  tata_sierra_ev: { width: 900, height: 511 },
  tata_tiago: { width: 900, height: 532 },
  tata_tiago_ev: { width: 900, height: 523 },
  tata_tigor: { width: 900, height: 426 },
  tata_tigor_ev: { width: 900, height: 452 },
  toyota_fortuner: { width: 900, height: 459 },
  toyota_glanza: { width: 900, height: 462 },
  toyota_innova_crysta: { width: 900, height: 539 },
  toyota_innova_hycross: { width: 900, height: 480 },
  toyota_urban_cruiser_ebella: { width: 900, height: 446 },
  toyota_urban_cruiser_hyryder: { width: 900, height: 472 },
  toyota_urban_cruiser_taisor: { width: 900, height: 471 },
  vinfast_vf6: { width: 900, height: 477 },
  volkswagen_taigun: { width: 900, height: 505 },
  volkswagen_virtus: { width: 900, height: 349 },
};

export type CarPicture = { src: string; width: number; height: number };

/** Browsers and the image cache keep a picture by its file name, so a car whose
 * live picture is redrawn needs a new version here (then run the export). */
const REDRAWN: Record<string, number> = { maruti_swift: 2 };

const slugOf = (carId: string) => carId.replace(/_/g, "-") + (REDRAWN[carId] ? `-v${REDRAWN[carId]}` : "");

/** The car's transparent cut-out for the page, or null when it has none yet. */
export function carCutout(carId: string): CarPicture | null {
  const size = CUTOUT_SIZES[carId];
  return size ? { src: `/cars/${slugOf(carId)}-cutout.webp`, ...size } : null;
}

/** The 1200x800 studio picture for link previews, or null. */
export function carOgImage(carId: string): CarPicture | null {
  return CUTOUT_SIZES[carId] ? { src: `/cars/${slugOf(carId)}.webp`, width: 1200, height: 800 } : null;
}

/** The studio picture in the shape pageMetadata() takes, or undefined for the site's default image. */
export function carPreviewImage(carId: string, name: string) {
  const og = carOgImage(carId);
  return og ? { url: og.src, width: og.width, height: og.height, alt: `${name} (illustration)` } : undefined;
}
