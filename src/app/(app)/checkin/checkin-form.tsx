"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type ComponentProps, type FormEvent } from "react";
import { Chevron } from "@/components/exercise";
import { Card, Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import {
  DURATIONS,
  metricsToForm,
  NUMBER_LIMITS,
  type CheckinField,
  type CheckinFormValues,
  type ClockKey,
  type DurationKey,
  type NumberKey,
} from "@/lib/checkin-form";
import { hasMetrics } from "@/components/photo-inbox-button";
import { formatDayVi } from "@/lib/dates";
import { fillInbox, takeCheckin, useInbox, type Inbox } from "@/lib/watch/inbox";
import type { WatchKey, WatchReading } from "@/lib/watch/parse";
import type { ScreenshotReadings } from "@/lib/watch/read-screenshots";
import { InboxActivities, type SessionsByDay } from "../activity/inbox-activities";
import { saveCheckin } from "./actions";
import { ScreenshotReader } from "./screenshot-reader";

const FORM_ID = "checkin-form";
const RATINGS = ["1", "2", "3", "4", "5"];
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

/** Which inputs a screenshot filled in, and whether the number needs a second look. */
type Marks = { [K in WatchKey]?: "read" | "review" };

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
  saved,
  version,
  maxDay,
  sessions,
}: {
  saved: CheckinFormValues;
  version: string;
  maxDay: string;
  sessions: SessionsByDay;
}) {
  const inbox = useInbox();
  const reading = inbox?.checkin;
  const fits = reading ? reading.day === null || reading.day === saved.day : false;

  return (
    <>
      <InboxActivities sessions={sessions} today={maxDay} />
      {/*
        The form keeps its values in state, and Next keeps visited routes mounted
        (Activity). Remounting when the day or its saved data changes stops a
        revisit from showing stale values.
      */}
      <CheckinForm key={`${saved.day}:${version}`} saved={saved} maxDay={maxDay} inbox={fits ? inbox : null} />
    </>
  );
}

function CheckinForm({ saved, maxDay, inbox }: { saved: CheckinFormValues; maxDay: string; inbox: Inbox | null }) {
  const [state, formAction, pending] = useActionState(saveCheckin, { errors: [] });
  const [values, setValues] = useState<CheckinFormValues>(saved);
  const [marks, setMarks] = useState<Marks>({});
  const [summary, setSummary] = useState<string[]>([]);
  const [showDetails, setShowDetails] = useState(() => DETAIL_FIELDS.some((name) => values[name] !== ""));
  const [appliedInbox, setAppliedInbox] = useState<number | null>(null);
  const router = useRouter();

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
        if (metric) setMarks((current) => ({ ...current, [metric]: undefined }));
      },
      className: mark === "review" ? "border-intense! ring-1 ring-intense" : mark === "read" ? "border-accent!" : "",
    };
  }

  function number(key: Exclude<NumberKey, "energy" | "soreness">, hint: string) {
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

  return (
    <>
      <ScreenshotReader maxDay={maxDay} summary={summary} onRead={open}>
        {/* With everything filled in there is no need to scroll to the end of the form. */}
        {Object.keys(marks).length > 0 ? (
          <PrimaryButton type="submit" form={FORM_ID} disabled={pending}>
            {pending ? "Đang lưu…" : "Lưu luôn"}
          </PrimaryButton>
        ) : null}
      </ScreenshotReader>

      <form id={FORM_ID} action={formAction} onSubmit={submit} className="flex flex-col gap-5">
        <input type="hidden" name="source" value={Object.keys(marks).length > 0 ? "screenshot" : "manual"} />

        <Field label="Ngày">
          <TextInput type="date" name="day" defaultValue={saved.day} max={maxDay} required onChange={(event) => loadDay(event.target.value)} />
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
            // The browser cannot point at an invalid field while it is folded away.
            onInvalidCapture={() => setShowDetails(true)}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between font-medium [&::-webkit-details-marker]:hidden">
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

        <Rating
          name="energy"
          legend="Năng lượng khi thức dậy"
          low="Kiệt sức"
          high="Rất khỏe"
          value={values.energy}
          onChange={(energy) => setValues((current) => ({ ...current, energy }))}
        />
        <Rating
          name="soreness"
          legend="Độ mỏi cơ"
          low="Không mỏi"
          high="Rất mỏi"
          value={values.soreness}
          onChange={(soreness) => setValues((current) => ({ ...current, soreness }))}
        />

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

        <FormError messages={state.errors} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : "Lưu"}
        </PrimaryButton>
      </form>
    </>
  );
}

function Rating({
  name,
  legend,
  low,
  high,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  low: string;
  high: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-5 gap-2">
        {RATINGS.map((rating) => (
          <label key={rating} className="relative">
            <input type="radio" name={name} value={rating} checked={value === rating} onChange={() => onChange(rating)} className="peer sr-only" />
            <span className="flex h-12 items-center justify-center rounded-xl border border-border bg-background font-semibold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {rating}
            </span>
          </label>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted">
        <span>1 · {low}</span>
        <span>5 · {high}</span>
      </div>
    </fieldset>
  );
}
