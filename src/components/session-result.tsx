import { ExerciseThumb } from "@/components/exercise";
import { EXERCISES } from "@/lib/training/exercises";
import Link from "next/link";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import type { ExtraSession, SessionResult } from "@/lib/training/results";

/** What was done on a day beside the session it was planned for. */
export function ExtraSessions({ day, extras }: { day: string; extras: readonly ExtraSession[] }) {
  return extras.map(({ session, text }) => (
    <Link key={session} href={`/workouts/${session}?day=${day}`} data-extra className="flex min-h-11 flex-col justify-center rounded-xl bg-background px-3 py-2 text-sm">
      <span>
        <span className="text-muted">Đã ghi thêm</span> <span className="font-medium">{SESSION_LABEL[session]}</span>
      </span>
      <span className="text-muted">{text}</span>
    </Link>
  ));
}

/** What was lifted or run, made to be read at a glance. */
export function SessionResultView({ result }: { result: SessionResult }) {
  if (result.kind === "activity") {
    if (result.stats.length === 0) return <span className="text-sm text-muted">Đã lưu số liệu</span>;
    return (
      <span className="grid grid-cols-3 gap-2">
        {result.stats.map(({ value, unit }) => (
          <span key={unit} className="flex flex-col items-center rounded-xl bg-background py-2.5 leading-tight">
            <span className="text-lg font-semibold tabular-nums">{value}</span>
            <span className="text-xs text-muted">{unit}</span>
          </span>
        ))}
      </span>
    );
  }

  return (
    <span className="flex flex-col divide-y divide-border">
      {result.lifts.map(({ exercise, held, perSide, sets }) => {
        const weights = sets.map(({ kg }) => kg ?? 0);
        const heaviest = Math.max(...weights);
        // Nothing stands out when every set was the same.
        const varied = heaviest !== Math.min(...weights);
        return (
          <span key={exercise} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <ExerciseThumb id={exercise} className="h-12 w-12" />
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-sm font-medium">
                {EXERCISES[exercise].name}
                {perSide ? <span className="font-normal text-muted"> · kg mỗi bên</span> : null}
              </span>
              <span className="grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1.5">
                {sets.map(({ kg, amount }, index) => (
                  <SetTile key={index} kg={kg} amount={amount} held={held} top={varied && kg === heaviest} />
                ))}
              </span>
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** One set: the weight on top, the reps or seconds below. The heaviest weight stands out. */
function SetTile({ kg, amount, held, top }: { kg: number | null; amount: number; held: boolean; top: boolean }) {
  const unit = held ? "giây" : "lần";
  const [main, mainUnit] = kg === null ? [String(amount), unit] : [String(kg).replace(".", ","), "kg"];
  return (
    <span className={`flex flex-col items-center rounded-lg py-1 leading-tight ${top ? "bg-strength/15 text-strength" : "bg-background"}`}>
      <span className="whitespace-nowrap">
        <span className="text-sm font-semibold tabular-nums">{main}</span> <span className="text-[0.6875rem]">{mainUnit}</span>
      </span>
      {kg === null ? null : (
        <span className={`text-xs tabular-nums ${top ? "" : "text-muted"}`}>
          {amount} {unit}
        </span>
      )}
    </span>
  );
}
