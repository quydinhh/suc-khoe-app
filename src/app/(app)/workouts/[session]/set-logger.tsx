"use client";

import { createContext, use, useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { flushSync } from "react-dom";
import { startRest, stopRest } from "@/lib/rest-timer";
import { unlockSound } from "@/lib/sound";
import type { ExerciseId } from "@/lib/training/exercises";
import { showLift, showNextStep, type LiftLink } from "@/lib/training/lift-anchor";
import { countsPerSide, platesPerSide } from "@/lib/training/loads";
import type { LoggerSetup } from "@/lib/training/logger-options";
import { formatKg, MAX_SETS, restsTaken } from "@/lib/training/progression";
import { useSignInNeeded } from "@/lib/sign-in-again";
import { dropUnsent, saveSetsSoon, useAreSetsKept, useUnsent, type SetsToSave } from "@/lib/training/set-queue";
import { brokenRow, finishedSets, firstEntry, nextRow, oddWeight, rowName, rowProblem, toText, toValue, unitOf, warmupRows, type Entry, type Row } from "@/lib/training/set-rows";
import { FlowContext } from "./workout-flow";

type Entries = Partial<Record<ExerciseId, Entry>>;

/**
 * Sets typed on this page by exercise. Shared, because an exercise can be the
 * alternative to a main lift and an extra on the same page.
 */
const EntriesContext = createContext<[Entries, Dispatch<SetStateAction<Entries>>] | null>(null);

export function SetEntries({ children }: { children: ReactNode }) {
  return <EntriesContext value={useState<Entries>({})}>{children}</EntriesContext>;
}

/** The pause after typing before a finished set is sent again. */
const TYPING_MS = 600;

/** Warm-up sets need no more than a minute or so. */
const WARMUP_REST = [45, 60] as const;

const RESERVE = ["0", "1", "2", "3", "4+"];

/** Room for the tab bar and the timer above it. */
const ABOVE_TIMER = "scroll-mb-[calc(12.5rem+env(safe-area-inset-bottom))]";

/** A main lift's place in the workout. Extras have none: they are done in any order, or not at all. */
export type LiftPlace = { order: number; link: LiftLink };

/**
 * The set table of one exercise. The proposed numbers are already filled in,
 * so a set done as planned takes a single tap: it saves that set and starts
 * the rest.
 */
export function SetLogger({
  day,
  session,
  options,
  initial,
  rest,
  live,
  place,
}: {
  day: string;
  session: SetsToSave["session"];
  /** Logging as it happens, rather than filling in an earlier day. */
  live: boolean;
  place?: LiftPlace;
} & LoggerSetup) {
  const [chosen, setChosen] = useState(initial);
  const shared = use(EntriesContext);
  if (!shared) throw new Error("SetLogger needs a SetEntries parent");
  const [entries, setEntries] = shared;
  /** A set that was ticked off before its numbers were right. */
  const [problem, setProblem] = useState<{ index: number; text: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [touched, setTouched] = useState(false);
  const selectId = useId();
  const root = useRef<HTMLDivElement>(null);
  const flow = use(FlowContext);

  const option = options.find((candidate) => candidate.id === chosen) ?? options[0];
  const { load } = option;
  // What waits on the phone is newer than what the server had when it sent this page.
  const unsent = useUnsent().find((sets) => sets.day === day && sets.exercise === option.id);
  const areKept = useAreSetsKept();
  const signedOut = useSignInNeeded();
  const [kept, setKept] = useState(unsent);
  if (unsent && unsent !== kept) setKept(unsent);
  const newest = unsent ?? (kept?.exercise === option.id ? kept : null) ?? option.saved;

  const entry = entries[option.id] ?? firstEntry({ ...option, saved: newest });
  const { rows, rir } = entry;
  const weighted = load.kind === "weight";
  const unit = unitOf(load);
  const mainRows = rows.filter((row) => !row.warmup);
  const allDone = mainRows.length > 0 && mainRows.every((row) => row.done);
  const last = rows.length - 1;
  const asks = allDone && load.kind !== "hold" && rir === null;
  const next = nextRow(rows);

  const { name } = option;
  const lastSetAt = rows.reduce<string | null>((latest, { done, at }) => (done && at && (latest === null || at > latest) ? at : latest), null);
  useEffect(() => (flow && place ? flow.follow({ ...place, name, done: allDone, asks, lastSetAt }) : undefined), [flow, place, name, allDone, asks, lastSetAt]);

  function update(next: Entry): Entry {
    setEntries((current) => ({ ...current, [option.id]: next }));
    setDeleting(false);
    return next;
  }

  /** Every way of saving ends here, so a finished set is never sent with a number missing. */
  function save(next: Entry, delay = 0) {
    if (brokenRow(next.rows, load) !== null) return;
    const sets = finishedSets(next.rows, load);
    saveSetsSoon({ day, session, exercise: option.id, perSide: countsPerSide(load), sets, rir: sets.length > 0 ? next.rir : null }, delay);
    setTouched(true);
  }

  /** Points out the first of the given rows that cannot be saved. */
  function isBlocked(indexes: readonly number[]): boolean {
    const index = indexes.find((candidate) => rowProblem(rows[candidate], load) !== null);
    setProblem(index === undefined ? null : { index, text: rowProblem(rows[index], load) ?? "" });
    return index !== undefined;
  }

  function toggle(index: number) {
    const row = rows[index];
    const others = rows.flatMap((other, i) => (other.done && i !== index ? [i] : []));
    if (isBlocked(row.done ? others : [index, ...others])) return;

    const done = !row.done;
    const change = () => {
      const changed = update({
        ...entry,
        rows: rows.map((other, i) => (i === index ? { ...other, done, at: done && live ? new Date().toISOString() : null } : other)),
      });
      save(changed);
      return changed;
    };
    if (!live) {
      change();
      return;
    }
    if (!done) {
      change();
      stopRest();
      return;
    }

    unlockSound();
    // The keyboard would cover what comes next.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    const following = place ? (flow?.after(place.order) ?? null) : null;
    // Scrolling needs the timer and the question about the last set in place.
    const left = flushSync(() => {
      const changed = change();
      const upNext = nextRow(changed.rows);
      if (upNext !== null) {
        const total = changed.rows.filter((other) => other.warmup === changed.rows[upNext].warmup).length;
        startRest(`Tiếp: ${rowName(changed.rows, upNext).toLowerCase()}/${total}, ${name}`, row.warmup ? WARMUP_REST : rest, place?.link);
      } else if (following) {
        startRest(`Tiếp: ${following.name}`, rest, following.link);
      } else {
        startRest(place ? "Xong các bài chính" : "Rồi sang bài tiếp theo", rest);
      }
      return upNext;
    });
    // Nothing is asked after a hold, so its last set leads straight on.
    if (left === null && load.kind === "hold") goOn();
    else if (root.current) showNextStep(root.current);
  }

  function goOn() {
    const following = live && place ? flow?.after(place.order) : null;
    if (following) showLift(following.link.anchor);
  }

  function answer(value: number) {
    const isFirst = rir === null;
    flushSync(() => save(update({ ...entry, rir: value })));
    // A corrected answer stays where it is.
    if (isFirst) goOn();
  }

  function finishAll() {
    if (isBlocked(rows.map((_, index) => index))) return;
    save(update({ ...entry, rows: rows.map((row) => ({ ...row, done: true })) }));
  }

  function edit(index: number, field: "kg" | "amount", value: string) {
    setProblem(null);
    const next = update({
      ...entry,
      rows: rows.map((row, i) => {
        if (i === index) return { ...row, [field]: value };
        // The weight usually stays the same for the sets still to come.
        return field === "kg" && !rows[index].warmup && i > index && !row.done && !row.warmup ? { ...row, kg: value } : row;
      }),
    });
    if (next.rows[index].done) save(next, TYPING_MS);
  }

  function addRow() {
    const above = rows.at(-1);
    update({
      ...entry,
      rows: [...rows, { kg: above?.kg ?? toText(option.kg), amount: above?.amount ?? toText(option.amount), done: false, at: null, warmup: false }],
    });
  }

  function removeRow() {
    if (rows[last].done && !deleting) {
      setDeleting(true);
      return;
    }
    setProblem(null);
    const next = update({ ...entry, rows: rows.slice(0, -1) });
    if (rows[last].done) save(next);
  }

  function addWarmup() {
    update({ ...entry, rows: [...warmupRows(toValue(mainRows[0]?.kg ?? "") ?? option.kg, load), ...rows].slice(0, MAX_SETS) });
  }

  function switchKind(index: number) {
    const next = update({ ...entry, rows: rows.map((row, i) => (i === index ? { ...row, warmup: !row.warmup } : row)) });
    if (rows[index].done) save(next);
  }

  /** Gives up what the server refused and shows what it has. */
  function discard() {
    dropUnsent({ day, exercise: option.id });
    setKept(undefined);
    setEntries((current) => ({ ...current, [option.id]: undefined }));
  }

  /** Finished sets are checked while typing, the others once they are ticked off. */
  function problemOf(row: Row, index: number): string | null {
    if (row.done) return rowProblem(row, load);
    return problem?.index === index ? problem.text : null;
  }

  const rests = restsTaken(rows.map((row) => ({ kg: null, amount: 0, at: row.done ? row.at : null })));

  return (
    <div ref={root} className="flex flex-col gap-3 rounded-xl border border-border px-2 py-3" data-logger={option.id}>
      {options.length > 1 ? (
        <label htmlFor={selectId} className="flex items-center justify-between gap-3 text-sm">
          <span className="shrink-0 text-muted">Bài đã tập</span>
          <select
            id={selectId}
            value={option.id}
            onChange={(event) => {
              setProblem(null);
              setDeleting(false);
              setTouched(false);
              setChosen(event.target.value as ExerciseId);
            }}
            className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-2 font-medium"
          >
            {options.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="text-sm">
        <p>
          <span className="text-muted">Đề xuất: </span>
          <span className="font-semibold">{option.suggested}</span>
        </p>
        <p className="text-muted">{option.reason}</p>
        {option.last ? <p className="text-muted">Lần trước: {option.last}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-[2rem_1.2fr_1fr_3rem] gap-2 text-xs text-muted">
          <span />
          <span className="text-center">{load.kind === "weight" ? `kg (${load.hint})` : ""}</span>
          <span className="text-center">{unit}</span>
          <span className="text-center">Xong</span>
        </div>
        {rows.map((row, index) => (
          <div key={index}>
            <div className="grid grid-cols-[2rem_1.2fr_1fr_3rem] items-center gap-2">
              {weighted ? (
                <button
                  type="button"
                  aria-label={`${rowName(rows, index)}, đổi thành ${row.warmup ? "hiệp chính" : "khởi động"}`}
                  onClick={() => switchKind(index)}
                  className={`h-12 rounded-lg text-sm font-semibold ${WIDER_TAP} ${row.warmup ? "bg-intense/10 text-intense" : "bg-muted/10 text-muted"}`}
                >
                  {row.warmup ? "KĐ" : rowName(rows, index).split(" ").at(-1)}
                </button>
              ) : (
                <span className="text-center text-sm font-semibold text-muted">{index + 1}</span>
              )}
              {load.kind === "weight" ? (
                <Stepper label={`${rowName(rows, index)}, số kí`} value={row.kg} step={load.grain} onChange={(value) => edit(index, "kg", value)} />
              ) : (
                <span className="text-center text-sm text-muted">Không tạ</span>
              )}
              <Stepper
                label={`${rowName(rows, index)}, số ${unit}`}
                value={row.amount}
                step={load.kind === "hold" ? 5 : 1}
                onChange={(value) => edit(index, "amount", value)}
              />
              <button
                type="button"
                aria-label={`${rowName(rows, index)} xong`}
                aria-pressed={row.done}
                data-next={index === next ? "" : undefined}
                onClick={() => toggle(index)}
                className={`flex h-12 items-center justify-center rounded-xl border-2 ${ABOVE_TIMER} ${
                  row.done ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </button>
            </div>
            <RowNote side={row.kg === rows[index - 1]?.kg ? null : platesPerSide(toValue(row.kg), load)} rest={rests[index]} />
            <RowProblem text={problemOf(row, index)} />
            {row.kg === rows[index - 1]?.kg && rows[index - 1].done ? null : <RowQuestion text={oddWeight(row, option, load)} />}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {weighted && rows.every((row) => !row.warmup && !row.done) ? <SmallButton onClick={addWarmup}>Thêm khởi động</SmallButton> : null}
        {rows.length < MAX_SETS ? <SmallButton onClick={addRow}>Thêm hiệp</SmallButton> : null}
        {rows.length > 1 ? <SmallButton onClick={removeRow}>{deleting ? `Xóa ${rowName(rows, last).toLowerCase()}?` : "Bớt hiệp"}</SmallButton> : null}
        {allDone || live ? null : <SmallButton onClick={finishAll}>Xong cả bài</SmallButton>}
      </div>

      {allDone && load.kind !== "hold" ? (
        <fieldset data-next={asks ? "" : undefined} className={ABOVE_TIMER}>
          <legend className="mb-2 text-sm font-medium">Hiệp cuối còn làm thêm được mấy lần nữa?</legend>
          <div className="grid grid-cols-5 gap-2">
            {RESERVE.map((label, value) => (
              <button
                key={label}
                type="button"
                aria-pressed={rir === value}
                onClick={() => answer(value)}
                className={`h-11 rounded-xl border text-sm font-semibold ${rir === value ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div role="status" className="text-xs empty:hidden">
        {unsent?.state === "sending" ? (
          <span className="text-muted">Đang lưu…</span>
        ) : unsent?.state === "waiting" ? (
          <span className="text-intense">{areKept ? `Đã cất trong máy, ${signedOut ? "đăng nhập lại" : "có mạng"} sẽ tự gửi.` : "Máy hết chỗ lưu. Đừng đóng app cho tới khi có mạng."}</span>
        ) : touched && !unsent && brokenRow(rows, load) === null ? (
          <span className="text-accent">Đã lưu</span>
        ) : null}
      </div>
      {unsent?.state === "invalid" || unsent?.state === "outdated" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
          <p className="basis-full">{unsent.state === "outdated" ? "Cách ghi số kí của bài này đã đổi. Bỏ rồi ghi lại nhé." : "Máy chủ không nhận các hiệp này. Xem lại số rồi gửi lại."}</p>
          {unsent.state === "invalid" ? <SmallButton onClick={() => save(entry)}>Gửi lại</SmallButton> : null}
          <SmallButton onClick={discard}>Bỏ</SmallButton>
        </div>
      ) : null}
    </div>
  );
}

function RowProblem({ text }: { text: string | null }) {
  return text === null ? null : (
    <p role="alert" className="pt-0.5 pl-10 text-sm text-danger">
      {text}
    </p>
  );
}

function RowQuestion({ text }: { text: string | null }) {
  return text === null ? null : (
    <p role="status" className="pt-0.5 pl-10 text-sm text-intense">
      {text}
    </p>
  );
}

/** What to load on the bar, and how long the pause before this set was. */
function RowNote({ side, rest }: { side: number | null; rest: number | null }) {
  const parts = [
    side === null ? null : side === 0 ? "Chỉ thanh đòn" : `Mỗi bên ${formatKg(side)}`,
    rest === null ? null : `đã nghỉ ${formatRestTaken(rest)} trước hiệp này`,
  ].filter((part) => part !== null);
  if (parts.length === 0) return null;
  const text = parts.join(", ");
  return <p className="pt-0.5 pl-10 text-xs text-muted">{text[0].toUpperCase() + text.slice(1)}</p>;
}

function formatRestTaken(seconds: number | null): string {
  if (seconds === null) return "";
  const minutes = Math.floor(seconds / 60);
  return minutes === 0 ? `${seconds} giây` : `${minutes} phút ${String(seconds % 60).padStart(2, "0")} giây`;
}

function SmallButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-xl border border-border bg-background px-3 text-sm font-medium active:opacity-80">
      {children}
    </button>
  );
}

/** Lets a narrow button be hit up to the middle of the gap around it, so neighbours never overlap. */
const WIDER_TAP = "relative after:absolute after:-inset-1";

function Stepper({ label, value, step, onChange }: { label: string; value: string; step: number; onChange: (value: string) => void }) {
  const move = (delta: number) => onChange(toText(Math.max(0, (toValue(value) ?? 0) + delta)));
  const button = `flex w-7 shrink-0 items-center justify-center text-lg text-muted active:text-foreground ${WIDER_TAP}`;
  return (
    <div className="flex h-12 rounded-xl border border-border bg-background focus-within:border-accent">
      <button type="button" aria-label={`${label}, giảm`} onClick={() => move(-step)} className={button}>
        −
      </button>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.target.select()}
        className="w-full min-w-0 bg-transparent text-center font-semibold outline-none"
      />
      <button type="button" aria-label={`${label}, tăng`} onClick={() => move(step)} className={button}>
        +
      </button>
    </div>
  );
}
