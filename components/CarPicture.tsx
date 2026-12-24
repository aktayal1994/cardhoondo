import Image from "next/image";
import { carCutout } from "../lib/cars/carPictures";

/**
 * The car's cut-out illustration in a fixed-shape box, so tall and low cars
 * line up on the same ground line. Renders nothing for a car without a picture.
 */
export default function CarPicture({
  carId,
  name,
  sizes,
  className = "",
  priority = false,
}: {
  carId: string;
  /** Alt text; pass "" where the car's name is already right beside it. */
  name: string;
  sizes: string;
  className?: string;
  priority?: boolean;
}) {
  const p = carCutout(carId);
  if (!p) return null;
  return (
    <span className={`relative block aspect-[16/9] ${className}`}>
      <span aria-hidden className="absolute inset-x-[8%] bottom-0 h-[12%] rounded-[50%] bg-denim/20 blur-md" />
      <Image
        src={p.src}
        width={p.width}
        height={p.height}
        alt={name ? `${name} (illustration)` : ""}
        sizes={sizes}
        priority={priority}
        className="relative h-full w-full object-contain object-bottom"
      />
    </span>
  );
}

/** One line per page that shows several cars, instead of a caption under each. */
export function PictureNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-ink-faint ${className}`}>
      Car pictures are our own illustrations, all drawn in white. The car you buy can differ in details.
    </p>
  );
}
