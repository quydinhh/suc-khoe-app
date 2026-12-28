import Link from "next/link";
import type { ReactNode } from "react";
import { SessionScene } from "@/components/figure";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Remarks } from "@/components/remarks";
import { Row, Rows } from "@/components/rows";
import { RunTargets } from "@/components/run-targets";
import { Stage, StageBar, StageLabel, StageTitle } from "@/components/stage";
import { buttonClass, Card } from "@/components/ui";
import type { Activity } from "@/db/schema";
import { ACTIVITY_FIELDS, EFFORTS, displayNumber, type ActivityKey, type CardioSession } from "@/lib/activity-form";
import { SESSION_LABEL } from "@/lib/plan/sessions";
import { estimateEffort, planFor, planSimulation, reviewWorkout, type Heart } from "@/lib/training/conditioning";
import type { Cycle } from "@/lib/training/cycle";
import type { AdviceLevel } from "@/lib/training/readiness";
import { NextRun, RunPage } from "./run-plan";

/** A match or run: before it what to do, after it what was recorded and what the coach makes of it. */
export function CardioPage({
  day,
  when,
  back,
  session,
  workouts,
  heart,
  today,
  level,
  cycle,
  effort,
  advice,
  notice,
  guide,
}: {
  /** Null for the guide without a date. */
  day: string | null;
  when: string | null;
  back: { href: string; label: string };
  session: CardioSession;
  /** Up to and including `day`, newest first. */
  workouts: readonly Activity[];
  heart: Heart;
  today: string;
  /** This morning's advice, when `day` is today. */
  level: AdviceLevel | null;
  /** The training cycle `day` falls in. */
  cycle: Cycle;
  /** How long and how hard, in words. */
  effort: string | null;
  advice: ReactNode;
  /** What comes first under the dark part of the screen. */
  notice: ReactNode;
  /** Warm-up, cool-down and the like. */
  guide: ReactNode;
}) {
  const saved = workouts.find((workout) => workout.day === day && workout.session === session);
  const plan = session === "match_sim" ? null : planFor(session, workouts, heart, cycle);
  const simulation = session === "match_sim" ? planSimulation(workouts, heart, cycle, saved ? null : level) : null;
  const label = SESSION_LABEL[session];
  const edit = `/activity?session=${session}&day=${day}`;

  if (saved) {
    return (
      <>
        <Stage opened>
          <StageBar back={back}>
            <Link href={edit} className="-mr-2 flex min-h-11 items-center px-2 font-semibold text-accent">
              Sửa
            </Link>
          </StageBar>
          <SessionScene session={session}>
            <p className="text-sm text-muted">{when}</p>
            <StageTitle>{label}</StageTitle>
          </SessionScene>
          <MainNumbers activity={saved} />
        </Stage>
        {notice}
        <Zones activity={saved} />
        <Card>
          <Remarks remarks={reviewWorkout(saved, workouts.filter((workout) => workout !== saved), heart)} />
        </Card>
        <Numbers activity={saved} />
        {simulation ? <NextRun key={simulation.kind} simulation={simulation} /> : null}
        {plan ? <PlanCard title={session === "football" ? plan.title : `Lần sau: ${plan.title}`} text={plan.text} targets={<RunTargets plan={plan} />} /> : null}
        {guide}
      </>
    );
  }

  // Before a run its button comes first, and on an earlier day nothing but the picture is left to do.
  const startsHere = simulation !== null && day === today;
  const photo =
    day !== null && day <= today ? (
      <Card key="photo" className="flex flex-col gap-2">
        <h2 className="mb-1 font-semibold">Tập xong thì gửi ảnh</h2>
        <PhotoInboxButton today={today} label={session === "football" ? "Chọn ảnh trận đấu" : "Chọn ảnh buổi chạy"} look={startsHere ? "quiet" : "wide"} />
        <Link href={edit} className={buttonClass("plain")}>
          Nhập tay
        </Link>
      </Card>
    ) : null;
  const rest = day === today ? [guide, photo] : [photo, guide];

  if (simulation) {
    return (
      <RunPage
        key={simulation.kind}
        simulation={simulation}
        day={day ?? today}
        starts={startsHere}
        advice={advice}
        top={
          <>
            <StageBar back={back} />
            <StageLabel title={label}>{when}</StageLabel>
          </>
        }
      >
        {notice}
        {rest}
      </RunPage>
    );
  }

  return (
    <>
      <Stage opened>
        <StageBar back={back} />
        <SessionScene session={session}>
          {when ? <p className="text-sm text-muted">{when}</p> : null}
          <StageTitle>{label}</StageTitle>
          {effort ? <p className="mt-1 text-sm text-muted">{effort}</p> : null}
        </SessionScene>
        <div className="mt-2 empty:hidden">{advice}</div>
      </Stage>
      {notice}
      {plan ? <PlanCard title={session === "football" ? plan.title : `Đề xuất lần này: ${plan.title}`} text={plan.text} targets={<RunTargets plan={plan} />} /> : null}
      {rest}
    </>
  );
}

function PlanCard({ title, text, targets }: { title: string; text: string; targets: ReactNode }) {
  return (
    <Card className="pb-1!">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 mb-2 text-sm text-muted">{text}</p>
      {targets}
    </Card>
  );
}

const MAIN = [
  { key: "durationMinutes", unit: "phút" },
  { key: "distanceKm", unit: "km" },
  { key: "avgHr", unit: "bpm trung bình" },
] as const satisfies readonly { key: ActivityKey; unit: string }[];

function MainNumbers({ activity }: { activity: Activity }) {
  const known = MAIN.filter(({ key }) => activity[key] !== null);
  if (known.length === 0) return null;
  return (
    <ul className="relative mt-3 grid grid-cols-3 gap-2">
      {known.map(({ key, unit }) => (
        <li key={key}>
          <span className="block text-[2rem] leading-8.5 display">{displayNumber(activity[key]!)}</span> <span className="block text-sm text-muted">{unit}</span>
        </li>
      ))}
    </ul>
  );
}

/** Numbers that say more side by side share a row. */
const NUMBERS: readonly { keys: readonly ActivityKey[]; both?: string }[] = [
  { keys: ["maxHr"] },
  { keys: ["hrEnd", "hrAfter"], both: "Nhịp tim lúc dừng, sau 2 phút" },
  { keys: ["topSpeed"] },
  { keys: ["calories", "activeCalories"], both: "Tổng calo, calo hoạt động" },
  { keys: ["aerobicEffect", "anaerobicEffect"], both: "Căng thẳng ưa khí, kỵ khí" },
  { keys: ["recoveryHours"] },
];

function Numbers({ activity }: { activity: Activity }) {
  const rating = activity.effort ?? estimateEffort(activity);
  const effort = EFFORTS.find((option) => option.value === rating);
  return (
    <Rows className="empty:hidden">
      {effort ? <Row title="Mức nặng" value={effort.label} /> : null}
      {NUMBERS.map(({ keys, both }) => {
        const known = keys.filter((key) => activity[key] !== null);
        if (known.length === 0) return null;
        const { label, unit } = ACTIVITY_FIELDS[known[0]];
        const values = known.map((key) => displayNumber(activity[key]!)).join(" và ");
        return <Row key={keys[0]} title={known.length === 2 && both ? both : label} value={unit === "0–5" ? values : `${values} ${unit}`} />;
      })}
    </Rows>
  );
}

/** Hardest first, like the watch lists them. One hue from dark to light, since the zones are steps of one scale. */
const ZONES = [
  { key: "zone5Minutes", color: "bg-zone-5" },
  { key: "zone4Minutes", color: "bg-zone-4" },
  { key: "zone3Minutes", color: "bg-zone-3" },
  { key: "zone2Minutes", color: "bg-zone-2" },
  { key: "zone1Minutes", color: "bg-zone-1" },
] as const satisfies readonly { key: ActivityKey; color: string }[];

function Zones({ activity }: { activity: Activity }) {
  const longest = Math.max(...ZONES.map(({ key }) => activity[key] ?? 0));
  if (longest === 0) return null;
  return (
    <Card>
      <h2 className="mb-1.5 font-semibold">Thời gian theo vùng của đồng hồ</h2>
      <ul>
        {ZONES.map(({ key, color }) => (
          <li key={key} className="grid grid-cols-[7.5rem_1fr_4rem] items-center gap-2.5 py-1.5 text-sm">
            <span className="text-muted">{ACTIVITY_FIELDS[key].label}</span>
            <span aria-hidden="true" className={`block h-3.5 min-w-0.75 rounded-sm ${color}`} style={{ width: `${((activity[key] ?? 0) / longest) * 100}%` }} />
            <span className="text-right font-semibold tabular-nums">{activity[key] === null ? "–" : `${activity[key]} phút`}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
