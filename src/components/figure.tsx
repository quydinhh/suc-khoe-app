import Image from "next/image";

const FIGURES = {
  squat: { src: "/figures/squat.webp", still: "/figures/squat-still.webp" },
  run: { src: "/figures/run.webp", still: "/figures/run-still.webp" },
  kick: { src: "/figures/kick.webp", still: null },
  sit: { src: "/figures/sit.webp", still: null },
} as const;

export type FigureName = keyof typeof FIGURES;

/** The person from the exercise pictures, fading into the dark top of a screen. Place it with `className`, away from anything that covers the head. */
export function Figure({ name, className }: { name: FigureName; className: string }) {
  const { src, still } = FIGURES[name];
  return (
    <picture className={`pointer-events-none absolute block aspect-4/3 figure-fade ${className}`}>
      {still ? <source media="(prefers-reduced-motion: reduce)" srcSet={still} /> : null}
      <Image src={src} alt="" fill unoptimized priority className="object-contain" />
    </picture>
  );
}
