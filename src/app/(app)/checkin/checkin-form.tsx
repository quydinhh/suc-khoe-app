"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { DeleteButton } from "@/components/delete-button";
import { Doubts } from "@/components/doubts";
import { Chevron } from "@/components/exercise";
import { NewDayNote } from "@/components/new-day-note";
import { Card, Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import {
  DURATIONS,
  filledMetrics,
  metricsToForm,
  NUMBER_LIMITS,
  type CheckinField,
  type CheckinFormValues,
  type ClockKey,
  type DurationKey,
  type NumberKey,
} from "@/lib/checkin-form";
import { hasMetrics } from "@/components/photo-inbox-button";
import { FIRST_RECORD_DAY, formatDayVi } from "@/lib/dates";
import { withRetry } from "@/lib/lost-answer";
import { useSteadyForm } from "@/lib/use-steady-form";
import { fillInbox, takeCheckin, useInbox, type Inbox } from "@/lib/watch/inbox";
import type { WatchKey, WatchReading } from "@/lib/watch/parse";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";
import { InboxActivities, type SessionsByDay } from "../activity/inbox-activities";
import { deleteCheckinAction, saveCheckin } from "./actions";
import { ReadingReview, type Marks } from "./reading-review";
import { ScreenshotReader } from "./screenshot-reader";

const FORM_ID = "checkin-form";
const save = withRetry(saveCheckin);
const DETAIL_DURATIONS = ["deepMinutes", "lightMinutes", "remMinutes", "napMinutes"] as const satisfies DurationKey[];
const DETAIL_NUMBERS = [
  { key: "awakenings", hint: "lần" },
  { key: "sleepHr", hint: "bpm" },
  { key: "spo2", hint: "%" },
  { key: "respRate", hint: "nhịp/phút" },
] as const satisfies { key: NumberKey; hint: string }[];
const DETAIL_FIELDS: readonly CheckinField[] = [
  ...DETAIL_DURATIONS.flatMap((key) => [DURATIONS[key].hours, DURATIONS[key].mins]),
  ...DETAIL_NUMBERS.map(({ key }) => key),
  "bedTime",
  "wakeTime",
];

function marksFrom(reading: WatchReading): Marks {
  const keys = Object.keys(reading.metrics) as WatchKey[];
  return Object.fromEntries(keys.map((key) => [key, reading.review.includes(key) ? "review" : "read"]));
}

function describe(reading: WatchReading): string[] {
  const count = Object.keys(reading.metrics).length;
  return [
    count > 0 ? `Đã điền ${count} chỉ số. Xem lại rồi bấm Lưu.` : "Không tìm thấy chỉ số nào trong ảnh.",
    reading.review.length > 0 ? `${reading.review.length} ô viền cam đọc chưa chắc, so lại với ảnh.` : null,
    reading.otherDay > 0 ? `Bỏ qua ${reading.otherDay} ảnh của ngày khác.` : null,
    count > 0 && reading.unread > 0 ? `${reading.unread} ảnh không có chỉ số nào app đọc được.` : null,
  ].filter((line) => line !== null);
}

/** The morning form, plus a form for every match or run found among the picked pictures. */
export function CheckinEditor({
  saved: latest,
  version,
  isToday,
  maxDay,
  sessions,
}: {
  saved: CheckinFormValues;
  /** "new" while nothing is saved for the day. */
  version: string;
  isToday: boolean;
  maxDay: string;
  sessions: SessionsByDay;
}) {
  const inbox = useInbox();
  const reading = inbox?.checkin;
  const { start, isKept, isTouched, moveOn, touch } = useSteadyForm({ day: latest.day, version, isToday, saved: latest }, Boolean(reading));
  const { saved } = start;
  const fits = reading ? reading.day === null || reading.day === saved.day : false;

  return (
    <>
      <InboxActivities sessions={sessions} today={maxDay} />
      {isKept ? <NewDayNote day={saved.day} onMoveOn={moveOn} /> : null}
      {/*
        The form keeps its values in state, and Next keeps visited routes mounted
        (Activity). Remounting when the day or its saved data changes stops a
        revisit from showing stale values.
      */}
      <div onInput={touch} data-touched={isTouched || undefined} className="contents">
        <CheckinForm key={`${saved.day}:${start.version}`} saved={saved} maxDay={maxDay} inbox={fits ? inbox : null} />
      </div>
      {start.version === "new" ? null : (
        <DeleteButton key={saved.day} action={deleteCheckinAction} name="day" value={saved.day}>
          Xóa số liệu ngày này
        </DeleteButton>
      )}
    </>
  );
}

function CheckinForm({ saved, maxDay, inbox }: { saved: CheckinFormValues; maxDay: string; inbox: Inbox | null }) {
  const [state, formAction, pending] = useActionState(save, { errors: [], doubts: [] });
  const [values, setValues] = useState<CheckinFormValues>(saved);
  const [marks, setMarks] = useState<Marks>({});
  const [summary, setSummary] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(() => DETAIL_FIELDS.some((name) => values[name] !== ""));
  const [appliedInbox, setAppliedInbox] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const isRead = Object.keys(marks).length > 0;
  // Numbers from pictures are first shown to be compared. The form behind them is for corrections.
  const reviewing = isRead && !editing && state.errors.length === 0;

  // New pictures fill in their numbers once, on top of what is already typed.
  if (inbox?.checkin && inbox.id !== appliedInbox) {
    const reading = inbox.checkin;
    const read = metricsToForm(reading.metrics);
    setAppliedInbox(inbox.id);
    setValues((current) => ({ ...current, ...read }));
    setMarks((current) => ({ ...current, ...marksFrom(reading) }));
    setSummary([
      ...(inbox.moved ? [`Ảnh là của ${formatDayVi(saved.day)} nên app đã chuyển sang ngày đó.`] : []),
      ...describe(reading),
    ]);
    if (DETAIL_FIELDS.some((name) => read[name] !== undefined)) setShowDetails(true);
    setEditing(false);
  }

  function edit(field: CheckinField) {
    // The keyboard of an iPhone only opens for a focus within the tap itself.
    flushSync(() => {
      setEditing(true);
      if (DETAIL_FIELDS.includes(field)) setShowDetails(true);
    });
    const input = form.current?.elements.namedItem(field);
    if (input instanceof HTMLInputElement) input.focus();
  }

  function open(readings: ScreenshotReadings) {
    const day = hasMetrics(readings) ? readings.checkin?.day : null;
    const moves = Boolean(day) && day !== saved.day;
    fillInbox(readings, moves);
    if (moves) router.replace(`/checkin?day=${day}`);
    // The form for a match or run opens above this one.
    if (readings.activities.length > 0) window.scrollTo({ top: 0 });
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

  /** Props for the input of one form field. Correcting a number by hand clears its mark. */
  function bind(name: CheckinField, metric?: WatchKey): ComponentProps<"input"> {
    const mark = metric ? marks[metric] : undefined;
    return {
      name,
      value: values[name],
      onChange: (event) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
        if (mark) setMarks((current) => ({ ...current, [metric as WatchKey]: undefined }));
      },
      className: mark === "review" ? "border-intense! ring-1 ring-intense" : mark === "read" ? "border-accent!" : "",
    };
  }

  function number(key: NumberKey, hint: string) {
    const { label, min, max } = NUMBER_LIMITS[key];
    return (
      <Field key={key} label={label} hint={marks[key] === "review" ? `${hint}, so lại với ảnh` : hint}>
        <TextInput type="number" inputMode="numeric" min={min} max={max} {...bind(key, key)} />
      </Field>
    );
  }

  function duration(key: DurationKey, legend: string) {
    const { label, hours, mins } = DURATIONS[key];
    return (
      <fieldset key={key} className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
        <div className="grid grid-cols-2 gap-3">
          <TextInput type="number" inputMode="numeric" min={0} max={24} placeholder="Giờ" aria-label={`${label}, số giờ`} {...bind(hours, key)} />
          <TextInput type="number" inputMode="numeric" min={0} max={59} placeholder="Phút" aria-label={`${label}, số phút`} {...bind(mins, key)} />
        </div>
        {marks[key] === "review" ? <span className="text-xs text-muted">So lại với ảnh</span> : null}
      </fieldset>
    );
  }

  function clock(key: ClockKey, label: string) {
    return (
      <Field label={label}>
        <TextInput type="time" {...bind(key, key)} />
      </Field>
    );
  }

  const saveButton = (label: string, props?: ComponentProps<"button">) => (
    <PrimaryButton type="submit" disabled={pending} {...props}>
      {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : label}
    </PrimaryButton>
  );
  // With everything filled in there is no need to scroll to the end of the form.
  const saveNow = isRead ? saveButton("Lưu luôn", { form: FORM_ID }) : null;

  return (
    <>
      {reviewing ? (
        <ReadingReview day={saved.day} maxDay={maxDay} summary={summary} metrics={filledMetrics(values)} marks={marks} onRead={open} onEdit={edit}>
          {saveNow}
        </ReadingReview>
      ) : (
        <ScreenshotReader maxDay={maxDay} summary={summary} onRead={open}>
          {saveNow}
        </ScreenshotReader>
      )}

      <form
        ref={form}
        id={FORM_ID}
        action={formAction}
        onSubmit={submit}
        // The browser cannot point at an invalid field while it is out of sight.
        onInvalidCapture={() => {
          setEditing(true);
          setShowDetails(true);
        }}
        className="flex flex-col gap-5"
      >
        <input type="hidden" name="source" value={isRead ? "screenshot" : "manual"} />

        <div className={reviewing ? "hidden" : "contents"}>
          <Field label="Ngày">
            <TextInput type="date" name="day" defaultValue={saved.day} min={FIRST_RECORD_DAY} max={maxDay} required onChange={(event) => loadDay(event.target.value)} />
          </Field>

          {duration("sleepMinutes", "Thời gian ngủ đêm qua")}

          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            {number("readiness", "0–100")}
            {number("sleepScore", "0–100")}
            {number("restingHr", "bpm")}
            {number("hrvMs", "ms")}
          </div>

          <Card>
            <details
              className="group"
              open={showDetails}
              onToggle={(event) => setShowDetails(event.currentTarget.open)}
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">
                Chi tiết giấc ngủ
                <Chevron className="group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-4 pt-4">
                {DETAIL_DURATIONS.map((key) => duration(key, DURATIONS[key].label))}
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  {clock("bedTime", "Giờ đi ngủ")}
                  {clock("wakeTime", "Giờ thức dậy")}
                  {DETAIL_NUMBERS.map(({ key, hint }) => number(key, hint))}
                </div>
              </div>
            </details>
          </Card>

          <Field label="Ghi chú">
            <textarea
              name="note"
              rows={3}
              maxLength={1000}
              value={values.note}
              onChange={(event) => setValues((current) => ({ ...current, note: event.target.value }))}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </Field>
        </div>

        <FormError messages={state.errors} />
        <Doubts messages={state.doubts} />
        {reviewing ? null : saveButton("Lưu")}
      </form>
    </>
  );
}
