import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CoachNotes } from "@/components/coach-notes";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { ReminderPrompt } from "@/components/reminder-prompt";
import { Remarks } from "@/components/remarks";
import { SessionFigure } from "@/components/figure";
import { Fold, Row, RowLink, Rows } from "@/components/rows";
import { Stage } from "@/components/stage";
import { Card } from "@/components/ui";
import type { DailyCheckin } from "@/db/schema";
import { isCardioSession } from "@/lib/activity-form";
import type { DaysOff } from "@/lib/plan/days-off";
import { contradicts, coveredLevel } from "@/lib/analysis/freshness";
import { getAnalysis } from "@/lib/analysis/store";
import { hasWatchNumbers, listCheckinsSince } from "@/lib/checkins";
import { coachToday } from "@/lib/coach-data";
import { requireOwner } from "@/lib/dal";
import { addDays, formatClockLength, formatDayVi, formatDurationVi } from "@/lib/dates";
import { daysOff, getPlanDay, isEditableDay } from "@/lib/plan/week";
import type { Session } from "@/lib/plan/sessions";
import { getName } from "@/lib/profile";
import { planFor, planSimulation } from "@/lib/training/conditioning";
import { READINESS_BANDS, readinessBand, type Feeling } from "@/lib/training/readiness";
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

/** The date, and `button` beside it. */
function Heading({ name = null, day, button }: { name?: string | null; day?: string; button?: ReactNode }) {
  return (
    <div className="relative z-2 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h1 className="min-h-5.5 min-w-0 flex-1 font-semibold wrap-anywhere">
        <span className="sr-only">Hôm nay, </span>
        {name ? <span className="block text-sm font-normal text-muted">Chào {name}</span> : null}
        {day ? formatDayVi(day) : null}
      </h1>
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
  const top = (
    <>
      {/* The one place for pictures: a large button until this morning's numbers are in, and up here after that. */}
      <Heading name={name} day={day} button={needsNumbers ? null : <PhotoInboxButton today={day} label="Thêm ảnh" look="corner" />} />
      {checkin && !needsNumbers ? <Morning checkin={checkin} usual={usual} session={plan && !plan.busy ? plan.session : "rest"} /> : <QuickUpdate today={day} workout={awaited} />}
    </>
  );
  const asked = (
    <>
      {unresolved ? <MissedDay key={unresolved.day} day={unresolved.day} session={unresolved.session} /> : null}
      {first.length > 0 ? (
        <Card className="pb-1!">
          <h2 className="font-semibold">Huấn luyện viên nhắc</h2>
          <CoachNotes notes={first} />
        </Card>
      ) : null}
    </>
  );

  return (
    <>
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
          run={cardio === "zone2" ? planFor(cardio, activities, heart, cycle) : null}
          simulation={cardio === "match_sim" ? planSimulation(activities, heart, cycle, advice?.level) : null}
          result={result}
          progress={strengthProgress(plan, logs, cycle)}
          awaitsPhoto={awaited !== null && !needsNumbers}
          awaitsNumbers={needsNumbers}
          extras={extraSessions(plan, logs, activities)}
          top={top}
          asked={asked}
        />
      ) : (
        <>
          <Stage>{top}</Stage>
          {asked}
        </>
      )}

      <ReminderPrompt />

      <Rows>
        {analysis ? (
          <Fold title={analysis.headline} note={`Claude nhận xét lúc ${clockTime(analysis.updatedAt)}`}>
            <Remarks remarks={analysis.points} />
          </Fold>
        ) : null}
        {later.length > 0 ? (
          <Fold title={first.length > 0 ? "Nhắc thêm" : "Huấn luyện viên nhắc"}>
            <CoachNotes notes={later} />
          </Fold>
        ) : null}
        {checkin?.napMinutes ? <Row title="Ngủ ngắn" value={formatDurationVi(checkin.napMinutes)} /> : null}
        {checkin?.note ? <Row title={checkin.note} /> : null}
        {history.length > 0 ? (
          <Fold title={`${HISTORY_DAYS - 1} ngày gần đây`}>
            <ul>
              {history.map((checkin) => (
                <li key={checkin.day}>
                  <Link href={`/checkin?day=${checkin.day}`} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="font-medium">{formatDayVi(checkin.day)}</span>
                    <span className="text-right text-muted">{summarize(checkin)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        <RowLink href="/analyses" title="Nhận xét của Claude" />
      </Rows>

      {needsNumbers ? null : (
        <div className="grid grid-cols-2 text-center text-sm font-semibold text-accent">
          <Link href={`/checkin?day=${day}`} className="flex min-h-11 items-center justify-center">
            Sửa số liệu
          </Link>
          <Link href="/activity" className="flex min-h-11 items-center justify-center">
            Nhập tay trận, chạy
          </Link>
        </div>
      )}
    </>
  );
}

/** The four numbers that say how the night went, next to a figure doing today's session. */
function Morning({ checkin: { readiness, sleepMinutes, sleepScore, restingHr, hrvMs }, usual, session }: { checkin: DailyCheckin; usual: Usual; session: Session }) {
  const band = readiness === null ? null : readinessBand(readiness);
  return (
    <>
      <div className="relative flex h-47 items-center max-[389px]:h-41">
        <SessionFigure session={session} />
        <Link href="/progress" className="relative">
          <span className="-ml-1 block text-[8rem] leading-26 tracking-[-0.02em] text-accent display max-[389px]:text-[6.75rem] max-[389px]:leading-22.5">{readiness ?? "–"}</span>
          <span className="mt-1 block font-semibold">{band ? `Sẵn sàng · ${band.label}` : "Chưa có điểm sẵn sàng"}</span>
          {band ? (
            <span aria-hidden="true" className="mt-2.5 grid w-30.5 grid-cols-5 gap-0.75">
              {READINESS_BANDS.toReversed().map(({ min }) => (
                <span key={min} className={`h-1.25 rounded-full ${min === band.min ? "bg-accent" : "bg-border"}`} />
              ))}
            </span>
          ) : null}
        </Link>
      </div>
      <ul className="relative -mx-5 grid grid-cols-3 divide-x divide-border border-y border-border px-2">
        <Metric href="/progress/sleep?back=today" label="Ngủ" value={sleepMinutes === null ? null : formatClockLength(sleepMinutes)} note={sleepScore === null ? null : `Điểm ${sleepScore}`} />
        <Metric href="/progress/hrv?back=today" label="HRV" value={hrvMs} unit="ms" note={usualText(usual.hrvMs)} />
        <Metric href="/progress/heart?back=today" label="Tim nghỉ" value={restingHr} unit="bpm" note={usualText(usual.restingHr)} />
      </ul>
    </>
  );
}

function Metric({ href, label, value, unit, note }: { href: string; label: string; value: string | number | null; unit?: string; note: string | null }) {
  return (
    <li>
      <Link href={href} className="flex min-h-18 flex-col px-3 pt-2 pb-2.5 active:bg-fill">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-[2.125rem] leading-8.5 display">
          {value ?? "–"}
          {unit && value !== null ? <span className="font-sans text-sm font-semibold text-muted"> {unit}</span> : null}
        </span>
        {note ? <span className="text-xs text-muted">{note}</span> : null}
      </Link>
    </li>
  );
}

const usualText = (range: Range | null) => (range ? `Thường ${range.low}–${range.high}` : null);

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
      <Stage>
        <Heading />
        <div aria-busy="true" className="h-112" />
      </Stage>
      <div className="h-37 animate-pulse rounded-[22px] bg-surface" />
    </>
  );
}
