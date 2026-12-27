import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CoachNotes } from "@/components/coach-notes";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { ReminderPrompt } from "@/components/reminder-prompt";
import { Remarks } from "@/components/remarks";
import { Chevron } from "@/components/exercise";
import { Card, TextLink } from "@/components/ui";
import type { DailyCheckin } from "@/db/schema";
import { isCardioSession } from "@/lib/activity-form";
import type { DaysOff } from "@/lib/plan/days-off";
import { contradicts, coveredLevel } from "@/lib/analysis/freshness";
import { getAnalysis } from "@/lib/analysis/store";
import { hasWatchNumbers, listCheckinsSince } from "@/lib/checkins";
import { coachToday } from "@/lib/coach-data";
import { requireOwner } from "@/lib/dal";
import { addDays, formatDayVi, formatDurationVi } from "@/lib/dates";
import { daysOff, getPlanDay, isEditableDay } from "@/lib/plan/week";
import { getName } from "@/lib/profile";
import { planFor } from "@/lib/training/conditioning";
import { readinessBand, type Feeling } from "@/lib/training/readiness";
import { extraSessions, isReplaced, sessionResult, strengthProgress } from "@/lib/training/results";
import type { Range, Usual } from "@/lib/training/usual";
import { clockTime, today } from "@/lib/today";
import { MissedDay } from "./missed-day";
import { TodayPlanCard } from "./plan/today-plan-card";
import { QuickUpdate } from "./quick-update";

export const metadata: Metadata = { title: "Hôm nay" };

const HISTORY_DAYS = 7;
/** More than this at once is a list to skim, not advice. */
const MAX_NOTES = 2;

export default function TodayPage() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <TodayContent />
    </Suspense>
  );
}

/** `children` is the line under the title, `button` sits beside both. */
function Heading({ button, children }: { button?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-bold">Hôm nay</h1>
        <p className="mt-1 min-h-5 text-sm wrap-anywhere text-muted">{children}</p>
      </div>
      {button}
    </div>
  );
}

async function TodayContent() {
  await requireOwner();
  const day = today();
  // Comes first: it may create this week's plan, which the other reads rely on.
  const plan = await getPlanDay(day, day);
  const tomorrow = await getPlanDay(addDays(day, 1), day);

  const checkins = await listCheckinsSince(addDays(day, -(HISTORY_DAYS - 1)));
  const checkin = checkins.find((c) => c.day === day);
  const history = checkins.filter((c) => c.day !== day).reverse();
  const [{ days, cycle, notes, advice, illness, usual, lifts, activities, heart, logs }, written, covered, name] = await Promise.all([
    coachToday(plan, checkin),
    getAnalysis(day),
    coveredLevel(),
    getName(),
  ]);
  const applies = written && (written.session === null || written.session === plan?.session) && !contradicts(covered, advice);
  const analysis = applies ? written : null;
  // Claude has seen these notes, so its analysis replaces them. What the owner still has to do stays.
  const reminders = (analysis ? notes.filter(({ tone }) => tone === "act") : notes).slice(0, MAX_NOTES);
  const first = reminders.filter(({ tone, before }) => tone === "act" || before);
  const later = reminders.filter((note) => !first.includes(note));

  const yesterday = days.find((row) => row.day === addDays(day, -1));
  const unresolved =
    yesterday && yesterday.session !== "rest" && !yesterday.busy && !yesterday.done && !isReplaced(yesterday, activities) && isEditableDay(yesterday.day, day)
      ? yesterday
      : null;
  const cardio = plan && !plan.busy && isCardioSession(plan.session) ? plan.session : null;
  const result = plan ? sessionResult(plan, logs, activities) : null;
  const needsNumbers = !hasWatchNumbers(checkin);
  const awaited = result ? null : cardio;
  const off = plan ? await daysOff([plan], day) : new Map<string, DaysOff>();
  const metrics = checkin ? metricsOf(checkin, usual) : [];

  return (
    <>
      {/* The one place for pictures: a card of its own until this morning's numbers are in, and up here after that. */}
      <Heading button={needsNumbers ? null : <PhotoInboxButton today={day} label="Thêm ảnh" look="corner" />}>{name ? `Chào ${name} · ${formatDayVi(day)}` : formatDayVi(day)}</Heading>

      {needsNumbers ? <QuickUpdate today={day} workout={awaited} /> : null}

      {unresolved ? <MissedDay key={unresolved.day} day={unresolved.day} session={unresolved.session} /> : null}

      {analysis ? (
        <Card className="flex flex-col gap-3">
          <div>
            <p className="text-xs font-medium text-accent">Claude nhận xét lúc {clockTime(analysis.updatedAt)}</p>
            <h2 className="font-semibold">{analysis.headline}</h2>
          </div>
          <Remarks remarks={analysis.points} />
        </Card>
      ) : null}

      {first.length > 0 ? (
        <Card>
          <h2 className="font-semibold">Huấn luyện viên nhắc</h2>
          <CoachNotes notes={first} />
        </Card>
      ) : null}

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
            off: off.get(day) ?? null,
          }}
          cycle={cycle}
          advice={advice}
          illness={illness}
          feeling={checkin?.feeling ?? null}
          lifts={lifts.map(({ exercise, suggestion }) => ({ exercise, kg: suggestion.kg, sets: suggestion.sets, amount: suggestion.amount }))}
          run={cardio && cardio !== "football" ? planFor(cardio, activities, heart, cycle, advice?.level) : null}
          result={result}
          progress={strengthProgress(plan, logs, cycle)}
          awaitsPhoto={awaited !== null && !needsNumbers}
          extras={extraSessions(plan, logs, activities)}
        />
      ) : null}

      {later.length > 0 ? (
        <Card>
          <h2 className="font-semibold">{first.length > 0 ? "Nhắc thêm" : "Huấn luyện viên nhắc"}</h2>
          <CoachNotes notes={later} />
        </Card>
      ) : null}

      <ReminderPrompt />

      {checkin && (metrics.length > 0 || checkin.note) ? (
        <Card className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Số liệu hôm nay</h2>
            <TextLink href={`/checkin?day=${day}`}>Sửa</TextLink>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {metrics.map((metric) => (
              <div key={metric.label}>
                <dt className="text-xs text-muted">{metric.label}</dt>
                <dd className="text-lg font-semibold">{metric.value}</dd>
                {metric.usual ? <dd className="text-xs text-muted">{`Thường ${metric.usual.low}–${metric.usual.high}`}</dd> : null}
              </div>
            ))}
          </dl>
          {checkin.note ? <p className="text-sm text-muted">{checkin.note}</p> : null}
          {needsNumbers ? null : <TextLink href="/activity">Nhập tay trận, chạy</TextLink>}
        </Card>
      ) : null}

      {history.length > 0 ? (
        <Card className="py-1!">
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
              {HISTORY_DAYS - 1} ngày gần đây
              <Chevron className="group-open:rotate-180" />
            </summary>
            <ul className="divide-y divide-border">
              {history.map((checkin) => (
                <li key={checkin.day}>
                  <Link href={`/checkin?day=${checkin.day}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="font-medium">{formatDayVi(checkin.day)}</span>
                    <span className="text-right text-muted">{summarize(checkin)}</span>
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/analyses" className="flex min-h-11 items-center justify-between gap-3 py-2.5 text-sm font-medium">
                  Nhận xét của Claude
                  <Chevron className="-rotate-90" />
                </Link>
              </li>
            </ul>
          </details>
        </Card>
      ) : null}
    </>
  );
}

type Metric = { label: string; value: string | number | null; usual?: Range | null };

function metricsOf({ readiness, sleepMinutes, napMinutes, sleepScore, restingHr, hrvMs }: DailyCheckin, usual: Usual): Metric[] {
  const metrics: Metric[] = [
    { label: "Điểm sẵn sàng", value: readiness === null ? null : `${readiness} · ${readinessBand(readiness).label}` },
    { label: "Giấc ngủ", value: sleepMinutes === null ? null : formatDurationVi(sleepMinutes) },
    { label: "Ngủ ngắn", value: napMinutes ? formatDurationVi(napMinutes) : null },
    { label: "Điểm giấc ngủ", value: sleepScore },
    { label: "Nhịp tim nghỉ", value: restingHr === null ? null : `${restingHr} bpm`, usual: usual.restingHr },
    { label: "HRV", value: hrvMs === null ? null : `${hrvMs} ms`, usual: usual.hrvMs },
  ];
  return metrics.filter((metric) => metric.value !== null);
}

const FEELING_LABEL: Record<Feeling, string> = { tired: "Thấy mệt", pain: "Bị đau", sick: "Bị ốm", well: "Khỏe lại" };

function summarize(checkin: DailyCheckin): string {
  const parts = [
    checkin.readiness === null ? null : `Sẵn sàng ${checkin.readiness}`,
    checkin.sleepMinutes === null ? null : `Ngủ ${formatDurationVi(checkin.sleepMinutes)}`,
    checkin.restingHr === null ? null : `${checkin.restingHr} bpm`,
    checkin.hrvMs === null ? null : `HRV ${checkin.hrvMs}`,
    checkin.feeling === null ? null : FEELING_LABEL[checkin.feeling],
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(" · ") : "Đã nhập";
}

function TodaySkeleton() {
  return (
    <>
      <Heading />
      <div aria-busy="true" className="flex flex-col gap-4">
        <div className="h-44 animate-pulse rounded-2xl bg-surface" />
        <div className="h-32 animate-pulse rounded-2xl bg-surface" />
      </div>
    </>
  );
}
