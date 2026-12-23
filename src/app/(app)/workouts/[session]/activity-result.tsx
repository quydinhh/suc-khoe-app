import Link from "next/link";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Remarks } from "@/components/remarks";
import { RunTargets } from "@/components/run-targets";
import { Card } from "@/components/ui";
import type { Activity } from "@/db/schema";
import { ACTIVITY_FIELDS, EFFORTS, displayNumber, type ActivityKey, type CardioSession } from "@/lib/activity-form";
import { planFor, planSimulation, reviewWorkout } from "@/lib/training/conditioning";
import type { AdviceLevel } from "@/lib/training/readiness";
import { RunPlanCard } from "./run-plan-card";

const STATS: readonly ActivityKey[] = ["durationMinutes", "distanceKm", "calories", "avgHr", "maxHr", "topSpeed", "aerobicEffect", "anaerobicEffect", "recoveryHours"];

/** What was recorded of a match or run, what the coach makes of it, and the numbers for the next one. */
export function ActivitySection({
  day,
  session,
  workouts,
  today,
  level,
}: {
  /** Null for the guide without a date. */
  day: string | null;
  session: CardioSession;
  /** Up to and including `day`, newest first. */
  workouts: readonly Activity[];
  today: string;
  /** This morning's advice, when `day` is today. */
  level: AdviceLevel | null;
}) {
  const saved = workouts.find((workout) => workout.day === day && workout.session === session);
  const plan = session === "match_sim" ? null : planFor(session, workouts);
  // Speeds come first before a run and last after it.
  const simulation = session === "match_sim" ? planSimulation(workouts, saved ? null : level) : null;
  const run = simulation ? <RunPlanCard key={simulation.kind} simulation={simulation} done={saved !== undefined} day={day ?? today} today={today} /> : null;
  const edit = `/activity?session=${session}&day=${day}`;

  return (
    <>
      {saved ? null : run}
      {saved ? (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Kết quả</h2>
            <Link href={edit} className="text-sm font-medium text-accent">
              Sửa
            </Link>
          </div>
          <Stats activity={saved} />
          <Zones activity={saved} />
          <Remarks remarks={reviewWorkout(saved, workouts.filter((workout) => workout !== saved))} />
        </Card>
      ) : day !== null && day <= today ? (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">Tập xong thì gửi ảnh</h2>
            <p className="text-sm text-muted">Trong Huawei Health, mở buổi tập, bấm chia sẻ và lưu thành ảnh dài. App đọc số, nhận xét và chỉnh buổi sau cho bạn.</p>
          </div>
          <PhotoInboxButton today={today} label={session === "football" ? "Chọn ảnh trận đấu" : "Chọn ảnh buổi chạy"} />
          <Link href={edit} className="flex h-11 items-center justify-center text-sm font-medium text-accent">
            Nhập tay
          </Link>
        </Card>
      ) : null}

      {saved ? run : null}

      {plan ? (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              {session === "football" ? plan.title : `${saved ? "Lần sau" : "Đề xuất lần này"}: ${plan.title}`}
            </h2>
            <p className="text-sm text-muted">{plan.text}</p>
          </div>
          <RunTargets plan={plan} />
        </Card>
      ) : null}
    </>
  );
}

function Stats({ activity }: { activity: Activity }) {
  const effort = EFFORTS.find((option) => option.value === activity.effort);
  return (
    <dl className="grid grid-cols-3 gap-3">
      {STATS.map((key) => {
        const value = activity[key];
        if (value === null) return null;
        const { label, unit } = ACTIVITY_FIELDS[key];
        return (
          <div key={key}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-semibold">
              {displayNumber(value)}
              {unit === "0–5" ? "/5" : ` ${unit}`}
            </dd>
          </div>
        );
      })}
      {effort ? (
        <div>
          <dt className="text-xs text-muted">Bạn thấy</dt>
          <dd className="font-semibold">{effort.label}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** Hardest first, like the watch lists them. One hue from dark to light, since the zones are steps of one scale. */
const ZONES = [
  { key: "zone5Minutes", color: "bg-intense" },
  { key: "zone4Minutes", color: "bg-intense/80" },
  { key: "zone3Minutes", color: "bg-intense/60" },
  { key: "zone2Minutes", color: "bg-intense/40" },
  { key: "zone1Minutes", color: "bg-intense/25" },
] as const satisfies readonly { key: ActivityKey; color: string }[];

function Zones({ activity }: { activity: Activity }) {
  const zones = ZONES.map((zone) => ({ ...zone, label: ACTIVITY_FIELDS[zone.key].label, minutes: activity[zone.key] ?? 0 }));
  if (zones.every((zone) => zone.minutes === 0)) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold">Thời gian theo vùng nhịp tim</h3>
      <div className="flex h-4 gap-0.5" aria-hidden="true">
        {zones.map((zone) =>
          zone.minutes > 0 ? (
            <span
              key={zone.key}
              title={`${zone.label}: ${zone.minutes} phút`}
              className={`first:rounded-l last:rounded-r ${zone.color}`}
              style={{ flexGrow: zone.minutes }}
            />
          ) : null,
        )}
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {zones.map((zone) => (
          <li key={zone.key} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${zone.color}`} aria-hidden="true" />
            <span className="flex-1 text-muted">{zone.label}</span>
            <span className="font-medium tabular-nums">{zone.minutes} phút</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
