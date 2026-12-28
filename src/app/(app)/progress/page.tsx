import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Plot } from "@/components/plot";
import { Row, Rows } from "@/components/rows";
import { Card } from "@/components/ui";
import type { DailyCheckin } from "@/db/schema";
import { MEASURES } from "@/lib/charts";
import { hasWatchNumbers } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { addDays, WEEKDAYS_SHORT, weekdayIndex } from "@/lib/dates";
import { DAYS_IN_WEEK } from "@/lib/plan/planner";
import { listWeights } from "@/lib/profile";
import { today } from "@/lib/today";
import { HISTORY_DAYS } from "@/lib/training-log";
import { readinessBand } from "@/lib/training/readiness";
import { WeightRow } from "../profile/weight-row";
import { bedtime, chartsFor, loadMornings, type MeasureName, type Mornings } from "./mornings";
import { PartSkeleton, ProgressStage } from "./parts";

export const metadata: Metadata = { title: "Tiến bộ" };

export default function HealthPage() {
  return (
    <Suspense
      fallback={
        <>
          <ProgressStage part="Sức khỏe">
            <div className="h-50" />
          </ProgressStage>
          <PartSkeleton />
        </>
      }
    >
      <Health />
    </Suspense>
  );
}

async function Health() {
  await requireOwner();
  const day = today();
  const [mornings, weights] = await Promise.all([loadMornings(day), listWeights(addDays(day, -HISTORY_DAYS))]);
  const asleep = bedtime(mornings, 0);
  return (
    <>
      <ProgressStage part="Sức khỏe">
        <Readiness day={day} checkins={mornings.checkins} />
      </ProgressStage>
      {hasWatchNumbers(mornings.now) ? null : (
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">Chưa có số hôm nay</h2>
          <PhotoInboxButton today={day} label="Chọn ảnh Huawei Health" look="wide" />
        </Card>
      )}
      <MeasureCard name="sleep" mornings={mornings} />
      <MeasureCard name="hrv" mornings={mornings} />
      <MeasureCard name="heart" mornings={mornings} />
      <Rows>
        <Row title="Giờ đi ngủ" note={asleep.note} value={asleep.value} />
        <WeightRow today={day} weights={weights} />
      </Rows>
    </>
  );
}

/** This morning's score, and the days before it. */
function Readiness({ day, checkins }: { day: string; checkins: readonly DailyCheckin[] }) {
  const days = Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(day, i - DAYS_IN_WEEK + 1)).map((date) => ({ date, score: checkins.find((row) => row.day === date)?.readiness ?? null }));
  const now = days[DAYS_IN_WEEK - 1].score;
  return (
    <>
      <div className="mt-4 flex items-end justify-between gap-3">
        <p className={`-ml-0.5 text-[5.5rem] leading-18 tracking-[-0.02em] display ${now === null ? "text-muted" : "text-accent"}`}>{now ?? "–"}</p>
        <p className="text-right text-sm">
          Sẵn sàng
          <span className="block font-semibold">{now === null ? "Chưa có điểm hôm nay" : readinessBand(now).label}</span>
        </p>
      </div>
      <ol className="mt-4 grid grid-cols-7 gap-2 text-center text-sm" aria-label="Điểm sẵn sàng 7 ngày">
        {days.map(({ date, score }) => (
          <li key={date} className="flex flex-col justify-end">
            <span className={`text-lg leading-6 display ${date === day && score !== null ? "text-accent" : ""}`}>{score ?? "–"}</span>
            {/* The full height stands for 100. */}
            <span aria-hidden="true" className={`mt-1 block rounded-lg ${date === day && score !== null ? "bg-accent" : "bg-border"}`} style={{ height: `${Math.max(0.25, (score ?? 0) * 0.035)}rem` }} />
            <span className={`mt-1.5 text-xs ${date === day ? "font-semibold" : "text-muted"}`}>{WEEKDAYS_SHORT[weekdayIndex(date)]}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

function MeasureCard({ name, mornings }: { name: MeasureName; mornings: Mornings }) {
  const { title, short, unit } = MEASURES[name];
  const { value, usual, known } = mornings.of(name);
  const [month] = chartsFor(name, mornings);
  const average = month.stats.find(({ label }) => label === "Trung bình")?.value;
  return (
    <Link href={`/progress/${name}`} className="flex min-h-26 items-center justify-between gap-3 rounded-[22px] bg-surface p-4 transition-transform active:scale-[0.985]">
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block text-[2.375rem] leading-10.5 display">
          {value === null ? "–" : short(value)}
          {unit && value !== null ? <span className="font-sans text-sm font-semibold text-muted"> {unit}</span> : null}
        </span>
        <span className="block text-sm text-muted">{usual ? `Thường ${usual.low}–${usual.high}` : average ? `Trung bình ${average}` : known.length === 0 ? "Chưa có số" : month.note}</span>
      </span>
      {month.points.length > 0 ? <Plot {...month} picked={value === null ? undefined : month.points.at(-1)} className="h-13 w-32 shrink-0" /> : null}
    </Link>
  );
}
