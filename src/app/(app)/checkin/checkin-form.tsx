"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useId, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DeleteButton } from "@/components/delete-button";
import { Dock } from "@/components/dock";
import { Doubts } from "@/components/doubts";
import { NewDayNote } from "@/components/new-day-note";
import { PhotoButton } from "@/components/photo-button";
import { hasMetrics } from "@/components/photo-inbox-button";
import { Fold, Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { Card, Field, FormError, PrimaryButton, TextInput, UnitInput } from "@/components/ui";
import {
  DURATIONS,
  filledMetrics,
  metricInputs,
  metricLabel,
  metricsToForm,
  type CheckinField,
  type CheckinFormValues,
  type DurationKey,
  type MetricKey,
  type NumberKey,
} from "@/lib/checkin-form";
import { FIRST_RECORD_DAY, formatDayVi } from "@/lib/dates";
import { withRetry } from "@/lib/lost-answer";
import { useSteadyForm } from "@/lib/use-steady-form";
import { fillInbox, takeCheckin, useInbox, type Inbox } from "@/lib/watch/inbox";
import type { WatchKey, WatchReading } from "@/lib/watch/parse";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";
import { deleteCheckinAction, saveCheckin } from "./actions";
import { MetricSheet } from "./metric-sheet";
import { ReadingReview, type Marks } from "./reading-review";

const save = withRetry(saveCheckin);
const DETAIL_DURATIONS = ["deepMinutes", "lightMinutes", "remMinutes", "napMinutes"] as const satisfies DurationKey[];
const DETAILS = ["bedTime", "wakeTime", "awakenings", "sleepHr", "spo2", "respRate"] as const satisfies MetricKey[];
const DETAIL_FIELDS: readonly CheckinField[] = [...DETAIL_DURATIONS, ...DETAILS].flatMap((key) => metricInputs(key).map(({ name }) => name));

function marksFrom(reading: WatchReading): Marks {
  const keys = Object.keys(reading.metrics) as WatchKey[];
  return Object.fromEntries(keys.map((key) => [key, reading.review.includes(key) ? "review" : "read"]));
}

function describe({ checkin: reading, activities, moved }: Inbox, day: string): string[] {
  if (!reading) return [];
  const count = Object.keys(reading.metrics).length;
  return [
    moved ? `Ảnh là của ${formatDayVi(day)} nên app đã chuyển sang ngày đó.` : null,
    count === 0 ? "Không tìm thấy chỉ số nào trong ảnh." : null,
    reading.otherDay > 0 ? `Bỏ qua ${reading.otherDay} ảnh của ngày khác.` : null,
    count > 0 && reading.unread > 0 ? `${reading.unread} ảnh không có chỉ số nào app đọc được.` : null,
    count > 0 && activities.length > 0 ? `Trong ảnh còn ${activities.length} buổi tập. Lưu xong app mở tiếp.` : null,
  ].filter((line) => line !== null);
}

/** The morning form. Numbers from pictures come from the inbox. */
export function CheckinEditor({
  saved: latest,
  version,
  isToday,
  maxDay,
}: {
  saved: CheckinFormValues;
  /** "new" while nothing is saved for the day. */
  version: string;
  isToday: boolean;
  maxDay: string;
}) {
  const inbox = useInbox();
  const reading = inbox?.checkin;
  const { start, isKept, isTouched, moveOn, touch } = useSteadyForm({ day: latest.day, version, isToday, saved: latest }, Boolean(reading));
  const { saved } = start;
  const fits = reading ? reading.day === null || reading.day === saved.day : false;

  return (
    /*
      The form keeps its values in state, and Next keeps visited routes mounted
      (Activity). Remounting when the day or its saved data changes stops a
      revisit from showing stale values.
    */
    <div onInput={touch} data-touched={isTouched || undefined} className="contents">
      <CheckinForm
        key={`${saved.day}:${start.version}`}
        saved={saved}
        isSaved={start.version !== "new"}
        maxDay={maxDay}
        inbox={fits ? inbox : null}
        note={isKept ? <NewDayNote day={saved.day} onMoveOn={moveOn} /> : null}
      />
    </div>
  );
}

function CheckinForm({ saved, isSaved, maxDay, inbox, note }: { saved: CheckinFormValues; isSaved: boolean; maxDay: string; inbox: Inbox | null; note: ReactNode }) {
  const [state, formAction, pending] = useActionState(save, { errors: [], doubts: [] });
  const [values, setValues] = useState<CheckinFormValues>(saved);
  const [marks, setMarks] = useState<Marks>({});
  const [summary, setSummary] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(() => DETAIL_FIELDS.some((name) => values[name] !== ""));
  const [appliedInbox, setAppliedInbox] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<{ metric: MetricKey; open: boolean }>({ metric: "sleepMinutes", open: false });
  const formId = useId();
  const router = useRouter();
  const isRead = Object.keys(marks).length > 0;
  // Numbers from pictures are first shown to be compared. The form behind them is for more than a number or two.
  const reviewing = isRead && !editing && state.errors.length === 0;
  const unsure = Object.values(marks).filter((mark) => mark === "review").length;
  const metrics = filledMetrics(values);
  const messages = state.errors.length + state.doubts.length > 0;

  // New pictures fill in their numbers once, on top of what is already typed.
  if (inbox?.checkin && inbox.id !== appliedInbox) {
    const reading = inbox.checkin;
    const read = metricsToForm(reading.metrics);
    setAppliedInbox(inbox.id);
    setValues((current) => ({ ...current, ...read }));
    setMarks((current) => ({ ...current, ...marksFrom(reading) }));
    setSummary(describe(inbox, saved.day));
    if (DETAIL_FIELDS.some((name) => read[name] !== undefined)) setShowDetails(true);
    setEditing(false);
  }

  function pick(metric: MetricKey) {
    // The keyboard of an iPhone only opens for a focus within the tap itself.
    flushSync(() => setPicked({ metric, open: true }));
    const input = document.querySelector<HTMLInputElement>(`dialog[open] [data-metric="${metricInputs(metric)[0].name}"]`);
    input?.focus();
    input?.select();
  }

  function read(readings: ScreenshotReadings) {
    if (!hasMetrics(readings) && readings.activities.length > 0) {
      fillInbox({ ...readings, checkin: null });
      router.replace("/activity");
      return;
    }
    const day = hasMetrics(readings) ? readings.checkin?.day : null;
    const moves = Boolean(day) && day !== saved.day;
    fillInbox(readings, moves);
    if (moves) router.replace(`/checkin?day=${day}`);
    if (!readings.checkin) setSummary([]);
  }

  // Picking another day loads that day's saved values instead of silently
  // carrying this day's numbers over to it.
  function loadDay(value: string) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && value <= maxDay && value !== saved.day) {
      router.replace(`/checkin?day=${value}`);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    // Calling the action by hand keeps the entered values when the server
    // rejects them; React clears the form after an action it runs itself.
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    takeCheckin();
    startTransition(() => formAction(data));
  }

  /** Correcting a number by hand clears its mark. */
  function change(metric: MetricKey, name: CheckinField, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    if (marks[metric]) setMarks((current) => ({ ...current, [metric]: undefined }));
  }

  const look = (metric: MetricKey) => (marks[metric] === "review" ? "border-warn! ring-1 ring-warn" : marks[metric] === "read" ? "border-accent!" : "");
  const inputs = (metric: MetricKey) =>
    metricInputs(metric).map(({ name, label, unit, ...input }) => {
      const props: ComponentProps<"input"> = {
        ...input,
        name,
        value: values[name],
        onChange: (event) => change(metric, name, event.target.value),
        className: look(metric),
      };
      return unit === null ? <TextInput key={name} {...props} /> : <UnitInput key={name} {...props} unit={unit} inputMode="numeric" aria-label={label} />;
    });

  const field = (metric: NumberKey | (typeof DETAILS)[number]) => (
    <Field key={metric} label={metricLabel(metric)} hint={marks[metric] === "review" ? "So lại với ảnh" : undefined}>
      {inputs(metric)}
    </Field>
  );

  const duration = (metric: DurationKey, legend: string) => (
    <fieldset key={metric}>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="grid grid-cols-2 gap-3">{inputs(metric)}</div>
      {marks[metric] === "review" ? <span className="text-xs text-muted">So lại với ảnh</span> : null}
    </fieldset>
  );

  return (
    <>
      <Stage opened>
        <StageBar back={{ href: "/", label: "Hôm nay" }} />
        <StageTitle>{reviewing ? "Xem lại số" : "Nhập số liệu"}</StageTitle>
        <p className="mt-1 text-sm text-muted">{[formatDayVi(saved.day), reviewing ? `${metrics.length} chỉ số` : null].filter(Boolean).join(", ")}</p>
        {reviewing ? (
          <div role="status" className="mt-2 text-sm">
            <p>{unsure > 0 ? `${unsure} ô viền cam đọc chưa chắc, so lại với ảnh.` : "Chạm vào số nào sai để sửa."}</p>
            {summary.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ) : null}
      </Stage>
      {note}

      {reviewing ? (
        <ReadingReview metrics={metrics} marks={marks} onPick={pick} />
      ) : (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">Nhập bằng ảnh Huawei Health</h2>
            <p className="text-sm text-muted">Chế độ Ngủ (cả phần cuộn xuống), Nhịp tim, điểm sẵn sàng.</p>
          </div>
          <PhotoButton maxDay={maxDay} label={isRead ? "Chọn ảnh khác" : undefined} look="quiet" summary={summary} onRead={read} />
        </Card>
      )}

      <form
        id={formId}
        action={formAction}
        onSubmit={submit}
        // The browser cannot point at an invalid field while it is out of sight.
        onInvalidCapture={() => {
          setEditing(true);
          setShowDetails(true);
        }}
        className={reviewing ? "hidden" : "flex flex-col gap-3"}
      >
        <input type="hidden" name="source" value={isRead ? "screenshot" : "manual"} />
        {inbox && inbox.activities.length > 0 ? <input type="hidden" name="next" value="activity" /> : null}

        <Card className="flex flex-col gap-4">
          <Field label="Ngày">
            <TextInput type="date" name="day" defaultValue={saved.day} min={FIRST_RECORD_DAY} max={maxDay} required onChange={(event) => loadDay(event.target.value)} />
          </Field>
          {duration("sleepMinutes", "Thời gian ngủ đêm qua")}
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">{(["readiness", "sleepScore", "restingHr", "hrvMs"] as const).map(field)}</div>
        </Card>

        <Rows>
          <Fold title="Chi tiết giấc ngủ" open={showDetails} onToggle={setShowDetails}>
            <div className="flex flex-col gap-4">
              {DETAIL_DURATIONS.map((metric) => duration(metric, DURATIONS[metric].label))}
              <div className="grid grid-cols-2 gap-x-3 gap-y-4">{DETAILS.map(field)}</div>
            </div>
          </Fold>
        </Rows>

        <Card>
          <Field label="Ghi chú">
            <textarea
              name="note"
              rows={3}
              maxLength={1000}
              value={values.note}
              onChange={(event) => setValues((current) => ({ ...current, note: event.target.value }))}
              className="w-full rounded-[14px] border border-border bg-surface px-3.5 py-2.5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </Field>
        </Card>
      </form>
      {isSaved && !reviewing ? (
        <DeleteButton action={deleteCheckinAction} name="day" value={saved.day}>
          Xóa số liệu ngày này
        </DeleteButton>
      ) : null}

      <MetricSheet
        metric={picked.metric}
        open={picked.open}
        isUnsure={marks[picked.metric] === "review"}
        values={values}
        onChange={(name, value) => change(picked.metric, name, value)}
        onClose={() => setPicked((current) => ({ ...current, open: false }))}
      />

      <Dock label="Lưu số liệu" tall={reviewing || messages}>
        <div className="flex flex-col gap-2">
          <FormError messages={state.errors} />
          <Doubts messages={state.doubts} form={formId} />
          <PrimaryButton type="submit" form={formId} disabled={pending}>
            {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : "Lưu"}
          </PrimaryButton>
          {reviewing ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setEditing(true)} className="min-h-12 rounded-2xl bg-fill text-sm font-semibold active:opacity-80">
                Sửa số
              </button>
              <PhotoButton maxDay={maxDay} label="Chọn ảnh khác" look="quiet" onRead={read} />
            </div>
          ) : null}
        </div>
      </Dock>
    </>
  );
}
