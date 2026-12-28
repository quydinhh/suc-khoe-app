"use client";

import { startTransition, useActionState, useEffect, useEffectEvent, useId, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { Dock } from "@/components/dock";
import { Doubts } from "@/components/doubts";
import { SessionScene } from "@/components/figure";
import { Remarks } from "@/components/remarks";
import { Fold, RowLink, Rows } from "@/components/rows";
import { Stage, StageBar, StageTitle } from "@/components/stage";
import { buttonClass, Card, Field, FormError, PrimaryButton, TextInput, UnitInput } from "@/components/ui";
import {
  ACTIVITY_FIELDS,
  CARDIO_SESSIONS,
  EDITED_FIELD,
  EFFORTS,
  isCardioSession,
  readMetrics,
  type ActivityFormValues,
  type ActivityKey,
  type CardioSession,
} from "@/lib/activity-form";
import { FIRST_RECORD_DAY, formatDayVi, isIsoDay } from "@/lib/dates";
import { withRetry } from "@/lib/lost-answer";
import { SESSION_LABEL, sessionInText } from "@/lib/plan/sessions";
import { estimateEffort } from "@/lib/training/conditioning";
import { saveActivityAction, type ActivityState } from "./actions";

const INITIAL: ActivityState = { errors: [], doubts: [], saved: null };
const save = withRetry(saveActivityAction);
const BACK = { href: "/", label: "Hôm nay" };

/** Shown as plain numbers, so checking a picture takes one look. */
const HEADLINES = [
  { key: "durationMinutes", label: "Thời lượng" },
  { key: "distanceKm", label: "Quãng đường" },
  { key: "calories", label: "Tổng calo" },
  { key: "avgHr", label: "Tim trung bình" },
  { key: "maxHr", label: "Tim cao nhất" },
  { key: "recoveryHours", label: "Phục hồi" },
] as const satisfies { key: ActivityKey; label: string }[];
const ZONES: readonly ActivityKey[] = ["zone5Minutes", "zone4Minutes", "zone3Minutes", "zone2Minutes", "zone1Minutes"];
const GROUPS: { title: string; keys: readonly ActivityKey[] }[] = [
  { title: "Số chính", keys: [...HEADLINES.map(({ key }) => key), "activeCalories", "topSpeed"] },
  { title: "Vùng nhịp tim", keys: ZONES },
  { title: "Hiệu suất và hồi phục", keys: ["aerobicEffect", "anaerobicEffect", "hrEnd", "hrAfter"] },
];
/** One for each answer: the harder, the higher. */
const EFFORT_BARS = ["h-1", "h-2", "h-3", "h-4", "h-5"];

const name = (session: CardioSession) => (session === "football" ? "trận đấu" : sessionInText(session));

/** One match or run to check and save. With a picture everything is filled in and one tap is enough. */
export function ActivityForm({
  initial,
  review = [],
  source,
  edited,
  maxDay,
  others = 0,
  onLeave,
  children,
}: {
  initial: ActivityFormValues;
  /** Fields the picture reader was not sure about. */
  review?: readonly (ActivityKey | "day" | "startTime")[];
  source: "manual" | "screenshot";
  /** The saved activity this form corrects, from `activityId`. */
  edited?: string;
  maxDay: string;
  /** How many more were in the pictures. */
  others?: number;
  /** Called when the owner is done with this picture. */
  onLeave?: () => void;
  /** Goes above the form. */
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(save, INITIAL);
  const [values, setValues] = useState(initial);
  const [unsure, setUnsure] = useState<ReadonlySet<string>>(() => new Set(review));
  const [open, setOpen] = useState(review.length > 0);
  const formId = useId();

  // Leaving the screen after saving clears the form, so it does not greet the owner next time.
  const leave = useEffectEvent(() => onLeave?.());
  const saved = state.saved !== null;
  useEffect(() => {
    if (!saved) return;
    window.scrollTo(0, 0);
    return () => leave();
  }, [saved]);

  const session = isCardioSession(values.session) ? values.session : null;
  const isPicture = source === "screenshot";
  const when = [isIsoDay(values.day) ? formatDayVi(values.day) : null, values.startTime || null].filter(Boolean).join(", ");

  if (state.saved && session) {
    return (
      <>
        <Stage opened>
          <StageBar back={BACK} />
          <SessionScene session={session}>
            <p className="text-sm text-muted">{when}</p>
            <div role="status">
              <StageTitle className="text-[2.125rem]! leading-9.5!">Đã lưu {name(session)}</StageTitle>
            </div>
          </SessionScene>
        </Stage>
        {state.saved.remarks.length > 0 ? (
          <Card>
            <Remarks remarks={state.saved.remarks} />
          </Card>
        ) : null}
        <Rows>
          <RowLink href={state.saved.href} replace title="Xem chi tiết và lần sau tập gì" />
        </Rows>
        {others > 0 ? (
          <button type="button" onClick={onLeave} className={buttonClass("main")}>
            Xem buổi tiếp theo
          </button>
        ) : null}
      </>
    );
  }

  // Until the owner picks one, the watch's numbers decide.
  const estimate = values.effort === "" ? estimateEffort(readMetrics(values)) : null;
  const effort = estimate === null ? values.effort : String(estimate);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  function bind(field: keyof ActivityFormValues): ComponentProps<"input"> {
    return {
      name: field,
      value: values[field],
      onChange: (event) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [field]: value }));
        setUnsure((current) => new Set([...current].filter((key) => key !== field)));
      },
      className: unsure.has(field) ? "border-warn! ring-1 ring-warn" : "",
    };
  }

  const dayAndTime = (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Ngày">
        <TextInput type="date" min={FIRST_RECORD_DAY} max={maxDay} required {...bind("day")} />
      </Field>
      <Field label="Giờ bắt đầu">
        <TextInput type="time" {...bind("startTime")} />
      </Field>
    </div>
  );

  const numbers = (keys: readonly ActivityKey[]) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      {keys.map((key) => (
        <Field key={key} label={ACTIVITY_FIELDS[key].label}>
          <UnitInput type="text" inputMode={ACTIVITY_FIELDS[key].decimals > 0 ? "decimal" : "numeric"} autoComplete="off" unit={ACTIVITY_FIELDS[key].unit} {...bind(key)} />
        </Field>
      ))}
    </div>
  );

  return (
    <>
      <Stage opened>
        <StageBar back={BACK}>
          {isPicture ? (
            <button type="button" onClick={onLeave} className="h-11 rounded-full bg-fill px-4 text-sm font-semibold active:opacity-80">
              Bỏ qua
            </button>
          ) : null}
        </StageBar>
        {isPicture && session ? (
          <SessionScene session={session}>
            <p className="text-sm text-muted">{when}</p>
            <StageTitle className="text-[2.125rem]! leading-9.5!">{SESSION_LABEL[session]}</StageTitle>
          </SessionScene>
        ) : (
          <>
            <StageTitle>{isPicture ? "Buổi mới" : edited && session ? `Sửa ${name(session)}` : "Trận đấu, buổi chạy"}</StageTitle>
            <p className="mt-1 text-sm text-muted">{when}</p>
          </>
        )}
        {isPicture ? <Headlines values={values} /> : null}
        {others > 0 ? <p className="mt-3 text-sm text-muted">Còn {others} buổi nữa trong ảnh.</p> : null}
      </Stage>
      {children}

      <form id={formId} action={formAction} onSubmit={submit} className="flex flex-col gap-3">
        <input type="hidden" name="source" value={source} />
        {edited ? <input type="hidden" name={EDITED_FIELD} value={edited} /> : null}

        <Card className="flex flex-col gap-5">
          {isPicture ? null : dayAndTime}
          {isPicture && initial.session === "football" ? (
            // The watch itself recorded a match, so there is nothing to ask.
            <input type="hidden" name="session" value="football" />
          ) : (
            <fieldset>
              <legend className="mb-2 font-semibold">Buổi này là</legend>
              <div className="flex flex-wrap gap-2">
                {CARDIO_SESSIONS.map((value) => (
                  <Choice key={value} name="session" value={value} checked={values.session === value} onPick={() => setValues((current) => ({ ...current, session: value }))} className="px-3.5 text-sm">
                    {value === "zone2" ? "Zone 2 hoặc môn khác" : SESSION_LABEL[value]}
                  </Choice>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset>
            <legend className="font-semibold">Mức nặng</legend>
            {estimate === null ? null : <p className="text-sm text-muted">App chấm theo nhịp tim. Bạn thấy khác thì đổi.</p>}
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {EFFORTS.map(({ value, label }, index) => (
                <Choice
                  key={value}
                  // The action works out the same, unless an earlier answer is saved. Under its own name that one is kept.
                  name={estimate === null ? "effort" : "estimate"}
                  value={String(value)}
                  checked={effort === String(value)}
                  onPick={() => setValues((current) => ({ ...current, effort: String(value) }))}
                  className="flex-col gap-1.5 py-2.5 text-xs"
                >
                  <span aria-hidden="true" className="flex h-5 items-end">
                    <span className={`w-3.5 rounded-sm ${EFFORT_BARS[index]} ${effort === String(value) ? "bg-action" : "bg-muted/60"}`} />
                  </span>
                  {label}
                </Choice>
              ))}
            </div>
          </fieldset>
        </Card>

        {isPicture ? (
          <div onInvalidCapture={() => setOpen(true)}>
            <Rows>
              <Fold title={unsure.size > 0 ? `Xem lại ${unsure.size} ô viền cam` : "Tất cả số liệu"} open={open} onToggle={setOpen}>
                <div className="flex flex-col gap-6 pt-1">
                  {dayAndTime}
                  {GROUPS.map(({ title, keys }) => (
                    <fieldset key={title}>
                      <legend className="mb-2 font-semibold">{title}</legend>
                      <PictureNote keys={keys} values={values} />
                      {numbers(keys)}
                    </fieldset>
                  ))}
                </div>
              </Fold>
            </Rows>
          </div>
        ) : (
          GROUPS.map(({ title, keys }) => (
            <Card key={title}>
              <h2 className="mb-3 font-semibold">{title}</h2>
              {numbers(keys)}
            </Card>
          ))
        )}
      </form>

      <Dock label="Lưu buổi tập" tall={state.errors.length + state.doubts.length > 0}>
        <div className="flex flex-col gap-2">
          <FormError messages={state.errors} />
          <Doubts messages={state.doubts} form={formId} />
          <PrimaryButton type="submit" form={formId} disabled={pending}>
            {pending ? "Đang lưu…" : state.doubts.length > 0 ? "Vẫn lưu" : "Lưu buổi này"}
          </PrimaryButton>
        </div>
      </Dock>
    </>
  );
}

function Headlines({ values }: { values: ActivityFormValues }) {
  return (
    <dl className="relative mt-4 grid grid-cols-3 gap-x-2 gap-y-3">
      {HEADLINES.map(({ key, label }) => (
        <div key={key} className="flex flex-col-reverse">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="text-[1.75rem] leading-7.5 whitespace-nowrap display">
            {values[key] === "" ? "–" : values[key]}
            {values[key] === "" ? null : <span className="font-sans text-xs font-semibold text-muted"> {ACTIVITY_FIELDS[key].unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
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

/** One answer of a few, as a button. */
function Choice({ name, value, checked, onPick, className, children }: { name: string; value: string; checked: boolean; onPick: () => void; className: string; children: ReactNode }) {
  return (
    <label className="relative">
      <input type="radio" name={name} value={value} checked={checked} onChange={onPick} className="peer sr-only" />
      <span
        className={`flex min-h-11 items-center justify-center rounded-[14px] bg-fill text-center font-semibold peer-checked:bg-accent peer-checked:text-accent-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 ${className}`}
      >
        {children}
      </span>
    </label>
  );
}
