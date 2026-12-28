import type { Metadata } from "next";
import { Suspense } from "react";
import type { DailyCheckin } from "@/db/schema";
import { requireOwner } from "@/lib/dal";
import { formatClockLength, formatDurationVi } from "@/lib/dates";
import { today } from "@/lib/today";
import { KnownRows, MeasureDetail } from "../detail";
import { bedtime, loadMornings } from "../mornings";
import { DetailSkeleton } from "../parts";

export const metadata: Metadata = { title: "Giấc ngủ" };

type Props = PageProps<"/progress/sleep">;

export default function SleepPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Sleep searchParams={searchParams} />
    </Suspense>
  );
}

const clock = (time: string) => time.slice(0, 5);

async function Sleep({ searchParams }: Pick<Props, "searchParams">) {
  await requireOwner();
  const mornings = await loadMornings(today());
  const { now } = mornings;
  const { back } = await searchParams;
  const usual = bedtime(mornings, 0);
  return (
    <MeasureDetail
      name="sleep"
      mornings={mornings}
      back={back}
      side={
        <>
          {now?.sleepScore == null ? null : `Điểm ${now.sleepScore}`}
          {now?.bedTime && now.wakeTime ? (
            <span className="block font-semibold tabular-nums">
              {clock(now.bedTime)} – {clock(now.wakeTime)}
            </span>
          ) : null}
        </>
      }
      under={now ? <Stages night={now} /> : null}
    >
      <KnownRows
        rows={[
          { title: "Giờ đi ngủ", note: usual.note, value: usual.value },
          { title: "Ngủ ngắn", value: now?.napMinutes ? formatDurationVi(now.napMinutes) : null },
          { title: "Thức giấc", value: now?.awakenings == null ? null : `${now.awakenings} lần` },
          { title: "Nhịp tim khi ngủ", value: now?.sleepHr == null ? null : `${now.sleepHr} bpm` },
          { title: "SpO₂", value: now?.spo2 == null ? null : `${now.spo2}%` },
          { title: "Nhịp thở", value: now?.respRate == null ? null : `${now.respRate} nhịp/phút` },
        ]}
      />
    </MeasureDetail>
  );
}

const STAGES = [
  { key: "deepMinutes", label: "Sâu", color: "bg-accent" },
  { key: "lightMinutes", label: "Nhẹ", color: "bg-accent/35" },
  { key: "remMinutes", label: "REM", color: "bg-accent/65" },
] as const satisfies readonly { key: keyof DailyCheckin; label: string; color: string }[];

/** How the night was divided. */
function Stages({ night }: { night: DailyCheckin }) {
  const known = STAGES.flatMap(({ key, ...stage }) => (night[key] === null ? [] : [{ ...stage, minutes: night[key] }]));
  if (known.length < STAGES.length) return null;
  return (
    <>
      <div aria-hidden="true" className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded">
        {known.map(({ label, color, minutes }) => (
          <span key={label} className={color} style={{ flexGrow: minutes }} />
        ))}
      </div>
      <dl className="mt-2.5 grid grid-cols-3 gap-2 text-sm">
        {known.map(({ label, color, minutes }) => (
          <div key={label}>
            <dt className="flex items-center gap-1.5 text-muted">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-xs ${color}`} />
              {label}
            </dt>
            <dd className="font-semibold tabular-nums">{formatClockLength(minutes)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
