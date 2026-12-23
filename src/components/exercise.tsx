import Image from "next/image";
import type { ReactNode } from "react";
import { EXERCISES, exercisePictures, type ExerciseId } from "@/lib/training/exercises";

/** The exercise in motion, with the working muscles in orange. People who asked for less motion get one frame. */
export function ExerciseMotion({ id }: { id: ExerciseId }) {
  const { motion, still } = exercisePictures(id);
  return (
    <picture className="relative block aspect-[4/3] overflow-hidden rounded-xl bg-studio">
      <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
      <Image src={motion} alt={`${EXERCISES[id].name}: ${EXERCISES[id].summary}`} fill unoptimized className="object-cover" />
    </picture>
  );
}

/** Small square picture used in lists. Decorative: the name is always next to it. */
export function ExerciseThumb({ id, className = "h-14 w-14" }: { id: ExerciseId; className?: string }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-xl bg-studio ${className}`}>
      <Image src={exercisePictures(id).thumb} alt="" fill unoptimized className="object-cover" />
    </span>
  );
}

export function MuscleChips({ id }: { id: ExerciseId }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Nhóm cơ">
      {EXERCISES[id].muscles.map((muscle) => (
        <li key={muscle} className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
          {muscle}
        </li>
      ))}
    </ul>
  );
}

export function Cues({ id }: { id: ExerciseId }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm marker:text-muted">
      {EXERCISES[id].cues.map((cue) => (
        <li key={cue}>{cue}</li>
      ))}
    </ul>
  );
}

/** A list row that opens to the moving picture and cues. */
export function ExerciseRow({ id, note, children }: { id: ExerciseId; note?: string; children?: ReactNode }) {
  const { name, summary } = EXERCISES[id];
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <ExerciseThumb id={id} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{name}</span>
          <span className="block text-sm text-muted">{note ?? summary}</span>
        </span>
        <Chevron className="group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 pb-4">
        {children}
        <ExerciseMotion id={id} />
        <MuscleChips id={id} />
        <Cues id={id} />
      </div>
    </details>
  );
}

export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-5 w-5 shrink-0 text-muted transition-transform ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
