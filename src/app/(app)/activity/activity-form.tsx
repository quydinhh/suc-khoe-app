"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useEffectEvent, useState, type ComponentProps, type FormEvent } from "react";
import { Doubts } from "@/components/doubts";
import { Chevron } from "@/components/exercise";
import { Remarks } from "@/components/remarks";
import { SessionIcon } from "@/components/session-badge";
import { Card, Field, FormError, PrimaryButton, TextInput } from "@/components/ui";
import {
  ACTIVITY_FIELDS,
  CARDIO_SESSIONS,
  EDITED_FIELD,
  EFFORTS,
  isCardioSession,
  readMetrics,
  type ActivityFormValues,
  type ActivityKey,
} from "@/lib/activity-form";
import { FIRST_RECORD_DAY, formatDayVi, isIsoDay } from "@/lib/dates";
import { withRetry } from "@/lib/lost-answer";
import { SESSION_LABEL, sessionInText } from "@/lib/plan/sessions";
import { estimateEffort } from "@/lib/training/conditioning";
import { saveActivityAction, type ActivityState } from "./actions";

const INITIAL: ActivityState = { errors: [], doubts: [], saved: null };
const save = withRetry(saveActivityAction);

/** Shown as plain numbers, so checking a picture takes one look. */
const HEADLINES = ["durationMinutes", "distanceKm", "calories", "avgHr", "maxHr", "recoveryHours"] as const satisfies ActivityKey[];
const ZONES: readonly ActivityKey[] = ["zone5Minutes", "zone4Minutes", "zone3Minutes", "zone2Minutes", "zone1Minutes"];
const GROUPS: { title: string; keys: readonly ActivityKey[] }[] = [
  { title: "Số chính", keys: [...HEADLINES, "activeCalories", "topSpeed"] },
  { title: "Vùng nhịp tim", keys: ZONES },
  { title: "Hiệu suất và hồi phục", keys: ["aerobicEffect", "anaerobicEffect", "hrEnd", "hrAfter"] },
];

/** One match or run to check and save. With a picture everything is filled in and one tap is enough. */
export function ActivityForm({
  initial,
  review = [],
  source,
  edited,
  maxDay,
  onLeave,
}: {
  initial: ActivityFormValues;
  /** Fields the picture reader was not sure about. */
  review?: readonly (ActivityKey | "day" | "startTime")[];
  source: "manual" | "screenshot";
  /** The saved activity this form corrects, from `activityId`. */
  edited?: string;
  maxDay: string;
  /** Called when the owner moves on after saving. */
  onLeave?: () => void;
}) {
  const [state, formAction, pending] = useActionState(save, INITIAL);
  const [values, setValues] = useState(initial);
  const [unsure, setUnsure] = useState<ReadonlySet<string>>(() => new Set(review));
  const [open, setOpen] = useState(source === "manual" || review.length > 0);

  // Leaving the screen after saving clears the form, so it does not greet the owner next time.
  const leave = useEffectEvent(() => onLeave?.());
  const saved = state.saved !== null;
  useEffect(() => (saved ? () => leave() : undefined), [saved]);

  const session = isCardioSession(values.session) ? values.session : null;

  if (state.saved && session) {
    return (
      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <SessionIcon session={session} />
          <p role="status" className="font-semibold">
            Đã lưu {sessionInText(session)} {formatDayVi(values.day)}
          </p>
        </div>
        <Remarks remarks={state.saved.remarks} />
        <Link href={state.saved.href} className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-accent">
          Xem chi tiết và lần sau tập gì
        </Link>
      </Card>
    );
  }

  // Until the owner picks one, the watch's numbers decide.
  const estimate = values.effort === "" ? estimateEffort(readMetrics(values)) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  function bind(name: keyof ActivityFormValues): ComponentProps<"input"> {
    return {
      name,
      value: values[name],
      onChange: (event) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
        setUnsure((current) => new Set([...current].filter((key) => key !== name)));
      },
      className: unsure.has(name) ? "border-intense! ring-1 ring-intense" : "",
    };
  }

  return (
    <Card>
      <form action={formAction} onSubmit={submit} className="flex flex-col gap-4">
        <input type="hidden" name="source" value={source} />
        {edited ? <input type="hidden" name={EDITED_FIELD} value={edited} /> : null}

        <div className="flex items-center gap-3">
          {session ? <SessionIcon session={session} /> : null}
          <div>
            <h2 className="font-semibold">{session ? SESSION_LABEL[session] : "Buổi mới"}</h2>
            <p className="text-sm text-muted">
              {[isIsoDay(values.day) ? formatDayVi(values.day) : null, values.startTime || null].filter(Boolean).join(", ")}
            </p>
          </div>
        </div>

        {source === "screenshot" ? (
          <dl className="grid grid-cols-3 gap-x-3 gap-y-3">
            {HEADLINES.map((key) => (
              <div key={key}>
                <dt className="text-xs text-muted">{ACTIVITY_FIELDS[key].label}</dt>
                <dd className="font-semibold">{values[key] === "" ? "–" : `${values[key]} ${ACTIVITY_FIELDS[key].unit}`}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {source === "screenshot" && initial.session === "football" ? (
          // The watch itself recorded a match, so there is nothing to ask.
          <input type="hidden" name="session" value="football" />
        ) : (
          <Choices
            legend="Buổi này là"
            name="session"
            options={CARDIO_SESSIONS.map((value) => ({ value, label: value === "zone2" ? "Zone 2 hoặc môn khác" : SESSION_LABEL[value] }))}
            value={values.session}
            onChange={(value) => setValues((current) => ({ ...current, session: value }))}
          />
        )}

        <Choices
          legend="Mức nặng"
          hint={estimate === null ? undefined : "App chấm theo nhịp tim. Bạn thấy khác thì đổi."}
          // The action works out the same, unless an earlier answer is saved. Under its own name that one is kept.
          name={estimate === null ? "effort" : "estimate"}
          options={EFFORTS.map((effort) => ({ value: String(effort.value), label: effort.label }))}
          value={estimate === null ? values.effort : String(estimate)}
          onChange={(value) => setValues((current) => ({ ...current, effort: value }))}
        />

        <FormError messages={state.errors} />
        <Doubts messages={state.doubts} />
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : "Lưu buổi này"}
        </PrimaryButton>

        <details
          className="group"
          open={open}
          onToggle={(event) => setOpen(event.currentTarget.open)}
          onInvalidCapture={() => setOpen(true)}
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
            {unsure.size > 0 ? `Xem lại ${unsure.size} ô viền cam` : "Tất cả số liệu"}
            <Chevron className="group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-5 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ngày">
                <TextInput type="date" min={FIRST_RECORD_DAY} max={maxDay} required {...bind("day")} />
              </Field>
              <Field label="Giờ bắt đầu">
                <TextInput type="time" {...bind("startTime")} />
              </Field>
            </div>
            {GROUPS.map((group) => (
              <fieldset key={group.title}>
                <legend className="mb-2 text-sm font-semibold">{group.title}</legend>
                {source === "screenshot" ? <PictureNote keys={group.keys} values={values} /> : null}
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  {group.keys.map((key) => (
                    <Field key={key} label={ACTIVITY_FIELDS[key].label} hint={ACTIVITY_FIELDS[key].unit}>
                      <TextInput type="text" inputMode={ACTIVITY_FIELDS[key].decimals > 0 ? "decimal" : "numeric"} autoComplete="off" {...bind(key)} />
                    </Field>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </details>
      </form>
    </Card>
  );
}

/** Says why numbers are empty or all zero, which otherwise looks like a picture that was read badly. */
function PictureNote({ keys, values }: { keys: readonly ActivityKey[]; values: ActivityFormValues }) {
  const missing = keys.filter((key) => values[key] === "");
  const notes = [
    missing.length > 0 ? `Không thấy trong ảnh: ${missing.map((key) => ACTIVITY_FIELDS[key].label.toLowerCase()).join(", ")}.` : null,
    keys === ZONES && keys.every((key) => values[key] === "0") ? "Gần như cả buổi nhịp tim thấp hơn vùng nhẹ nhất." : null,
  ].filter(Boolean);
  return notes.length > 0 ? <p className="-mt-1 mb-3 text-sm text-muted">{notes.join(" ")}</p> : null;
}

function Choices({
  legend,
  hint,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  name: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      {hint ? <p className="-mt-1 mb-2 text-sm text-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="relative">
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="peer sr-only" />
            <span className="flex min-h-11 items-center rounded-xl border border-border bg-background px-3 text-sm font-medium peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
