import Image from "next/image";
import type { ReactNode } from "react";
import { EXERCISES, exerciseImage, type ExerciseId } from "@/lib/training/exercises";

/** One drawing. Black line art on a transparent background, so dark mode only has to invert it. */
function Drawing({ src, alt }: { src: string; alt: string }) {
  return <Image src={src} alt={alt} fill unoptimized className="object-contain p-2 dark:invert" />;
}

/** Start and end position next to each other, or one wide drawing for a hold. */
export function ExerciseFrames({ id }: { id: ExerciseId }) {
  const { name, frames, artNote } = EXERCISES[id];
  const start = exerciseImage(id, 1);
  const end = exerciseImage(id, 2);
  return (
    <figure className="flex flex-col gap-1.5">
      <div className={`grid gap-2 ${frames === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
        {start ? (
          <div className={`relative rounded-xl bg-background ${frames === 2 ? "aspect-square" : "aspect-[2/1]"}`}>
            <Drawing src={start} alt={frames === 2 ? `${name}, tư thế bắt đầu` : name} />
          </div>
        ) : null}
        {end ? (
          <div className="relative aspect-square rounded-xl bg-background">
            <Drawing src={end} alt={`${name}, tư thế kết thúc`} />
          </div>
        ) : null}
      </div>
      {frames === 2 ? (
        <div aria-hidden="true" className="grid grid-cols-2 gap-2 text-center text-xs text-muted">
          <span>Bắt đầu</span>
          <span>Kết thúc</span>
        </div>
      ) : null}
      {artNote ? <figcaption className="text-xs text-muted">{artNote}</figcaption> : null}
    </figure>
  );
}

/** Small square picture used in lists. Decorative: the name is always next to it. */
export function ExerciseThumb({ id, className = "h-14 w-14" }: { id: ExerciseId; className?: string }) {
  // The end position tells most exercises apart better than the start.
  const src = exerciseImage(id, 2) ?? exerciseImage(id, 1);
  return (
    <span className={`relative block shrink-0 rounded-xl bg-background ${className}`}>
      {src ? <Drawing src={src} alt="" /> : null}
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

/** A list row that opens to the full drawings and cues. */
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
        <ExerciseFrames id={id} />
        {note ? <p className="text-sm text-muted">{summary}</p> : null}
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

/** Credit the license of the drawings asks for. */
export function ArtCredit() {
  return (
    <p className="text-xs text-muted">
      Hình minh họa phỏng theo{" "}
      <a href="https://github.com/everkinetic/data" target="_blank" rel="noreferrer" className="underline">
        Everkinetic
      </a>{" "}
      (Greg Priday, Frank Paczynski), giấy phép{" "}
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" className="underline">
        CC BY-SA 4.0
      </a>
      , đã chỉnh sửa.
    </p>
  );
}
