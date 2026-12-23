import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import type { DailyCheckin } from "@/db/schema";
import { listCheckinsSince } from "@/lib/checkins";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayVi, formatDurationVi } from "@/lib/dates";
import { getPlanDay } from "@/lib/plan/week";
import { readinessBand, trainingAdvice } from "@/lib/training/readiness";
import { today } from "@/lib/today";
import { TodayPlanCard } from "./plan/today-plan-card";

export const metadata: Metadata = { title: "Hôm nay" };

const HISTORY_DAYS = 7;

export default function TodayPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Hôm nay</h1>
      <Suspense fallback={<TodaySkeleton />}>
        <TodayContent />
      </Suspense>
    </>
  );
}

async function TodayContent() {
  await requireOwner();
  const day = today();
  // The two plan reads run one after the other: the first may create this week's plan.
  const [checkins, [plan, tomorrow]] = await Promise.all([
    listCheckinsSince(addDays(day, -(HISTORY_DAYS - 1))),
    getPlanDay(day, day).then(async (current) => [current, await getPlanDay(addDays(day, 1), day)] as const),
  ]);
  const todayCheckin = checkins.find((c) => c.day === day);
  const history = checkins.filter((c) => c.day !== day).reverse();

  return (
    <>
      <p className="-mt-3 text-sm text-muted">{formatDayVi(day)}</p>

      {plan ? (
        // Keyed by date so yesterday's status message is gone the next morning.
        <TodayPlanCard
          key={day}
          plan={{
            day,
            session: plan.session,
            coach: plan.coach,
            busy: plan.busy,
            done: plan.done,
            tomorrow: tomorrow?.session ?? null,
          }}
          advice={todayCheckin && !plan.busy && !plan.done ? trainingAdvice(plan.session, todayCheckin) : null}
        />
      ) : null}

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Số liệu sáng nay</h2>
          {todayCheckin ? (
            <Link href={`/checkin?day=${day}`} className="text-sm font-medium text-accent">
              Sửa
            </Link>
          ) : null}
        </div>
        {todayCheckin ? (
          <CheckinMetrics checkin={todayCheckin} />
        ) : (
          <>
            <p className="text-sm text-muted">
              Chưa có số liệu hôm nay. Chụp màn hình Huawei Health rồi chọn ảnh, app tự điền số và gợi ý mức tập.
            </p>
            <Link
              href="/checkin"
              className="flex h-12 items-center justify-center rounded-xl bg-accent font-semibold text-accent-foreground"
            >
              Gửi ảnh Huawei Health
            </Link>
          </>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">{HISTORY_DAYS - 1} ngày trước</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted">Chưa có dữ liệu. Sau vài ngày nhập, xu hướng sẽ hiện ở đây.</p>
        ) : (
          <ul className="divide-y divide-border">
            {history.map((checkin) => (
              <li key={checkin.day}>
                <Link href={`/checkin?day=${checkin.day}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-medium">{formatDayVi(checkin.day)}</span>
                  <span className="text-right text-muted">{summarize(checkin)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function CheckinMetrics({ checkin }: { checkin: DailyCheckin }) {
  const metrics: { label: string; value: string }[] = [
    {
      label: "Điểm sẵn sàng",
      value: checkin.readiness === null ? "–" : `${checkin.readiness} · ${readinessBand(checkin.readiness).label}`,
    },
    { label: "Giấc ngủ", value: checkin.sleepMinutes === null ? "–" : formatDurationVi(checkin.sleepMinutes) },
    { label: "Điểm giấc ngủ", value: checkin.sleepScore === null ? "–" : String(checkin.sleepScore) },
    { label: "Nhịp tim nghỉ", value: checkin.restingHr === null ? "–" : `${checkin.restingHr} bpm` },
    { label: "HRV", value: checkin.hrvMs === null ? "–" : `${checkin.hrvMs} ms` },
    ...(checkin.deepMinutes === null ? [] : [{ label: "Ngủ sâu", value: formatDurationVi(checkin.deepMinutes) }]),
    ...(checkin.remMinutes === null ? [] : [{ label: "Ngủ REM", value: formatDurationVi(checkin.remMinutes) }]),
    { label: "Năng lượng", value: checkin.energy === null ? "–" : `${checkin.energy}/5` },
    { label: "Độ mỏi cơ", value: checkin.soreness === null ? "–" : `${checkin.soreness}/5` },
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <dt className="text-xs text-muted">{metric.label}</dt>
            <dd className="text-lg font-semibold">{metric.value}</dd>
          </div>
        ))}
      </dl>
      {checkin.note ? <p className="text-sm text-muted">{checkin.note}</p> : null}
    </>
  );
}

function summarize(checkin: DailyCheckin): string {
  const parts = [
    checkin.readiness === null ? null : `Sẵn sàng ${checkin.readiness}`,
    checkin.sleepMinutes === null ? null : `Ngủ ${formatDurationVi(checkin.sleepMinutes)}`,
    checkin.restingHr === null ? null : `${checkin.restingHr} bpm`,
    checkin.hrvMs === null ? null : `HRV ${checkin.hrvMs}`,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" · ") : "Đã nhập";
}

function TodaySkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <div className="h-44 animate-pulse rounded-2xl bg-surface" />
      <div className="h-32 animate-pulse rounded-2xl bg-surface" />
    </div>
  );
}
