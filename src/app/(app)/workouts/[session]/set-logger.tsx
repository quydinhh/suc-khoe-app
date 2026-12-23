"use client";

import { createContext, use, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { ExerciseId } from "@/lib/training/exercises";
import type { LoggerOption, LoggerSetup } from "@/lib/training/logger-options";
import { platesPerSide } from "@/lib/training/loads";
import { formatKg, MAX_SETS, restsTaken, warmupSets } from "@/lib/training/progression";
import { startRest, stopRest } from "@/lib/rest-timer";
import { unlockSound } from "@/lib/sound";
import { saveSets, type SetsInput } from "./actions";

/** A row of the set table. `done` rows are saved; the others are only proposals. */
type Row = { kg: string; amount: string; done: boolean; at: string | null; warmup: boolean };
type Entry = { rows: Row[]; rir: number | null };

type Entries = Partial<Record<ExerciseId, Entry>>;

/**
 * Sets typed on this page by exercise. Shared, because an exercise can be the
 * alternative to a main lift and an extra on the same page.
 */
const EntriesContext = createContext<[Entries, Dispatch<SetStateAction<Entries>>] | null>(null);

export function SetEntries({ children }: { children: ReactNode }) {
  return <EntriesContext value={useState<Entries>({})}>{children}</EntriesContext>;
}

const toText = (value: number | null) => (value === null ? "" : String(value).replace(".", ","));

function toValue(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() === "" || !Number.isFinite(value) ? null : value;
}

function warmupRows(kg: number | null, option: LoggerOption): Row[] {
  return warmupSets(kg, option.load).map((set) => ({ kg: toText(set.kg), amount: toText(set.amount), done: false, at: null, warmup: true }));
}

function firstEntry(option: LoggerOption): Entry {
  const saved = (option.saved?.sets ?? []).map((set): Row => ({ kg: toText(set.kg), amount: toText(set.amount), done: true, at: set.at, warmup: set.warmup ?? false }));
  const main = saved.filter((row) => !row.warmup);
  const warmedUp = saved.length - main.length;
  const warmups = main.length === 0 && (option.warmsUp || warmedUp > 0) ? warmupRows(option.kg, option).slice(warmedUp) : [];
  const kg = main.at(-1)?.kg ?? toText(option.kg);
  const open = Array.from({ length: Math.max(0, option.sets - main.length) }, (): Row => ({ kg, amount: toText(option.amount), done: false, at: null, warmup: false }));
  return { rows: [...saved, ...warmups, ...open], rir: option.saved?.rir ?? null };
}

/** "Hiệp 2" or "Khởi động 1": warm-up and main sets are counted apart. */
function rowName(rows: readonly Row[], index: number): string {
  const { warmup } = rows[index];
  const number = rows.slice(0, index + 1).filter((row) => row.warmup === warmup).length;
  return `${warmup ? "Khởi động" : "Hiệp"} ${number}`;
}

/** Warm-up sets need no more than a minute or so. */
const WARMUP_REST = [45, 60] as const;

const RESERVE = ["0", "1", "2", "3", "4+"];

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
}: {
  day: string;
  session: SetsInput["session"];
  /** Logging as it happens, rather than filling in an earlier day. */
  live: boolean;
} & LoggerSetup) {
  const [chosen, setChosen] = useState(initial);
  const shared = use(EntriesContext);
  if (!shared) throw new Error("SetLogger needs a SetEntries parent");
  const [entries, setEntries] = shared;
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const lastSave = useRef(0);
  const delayed = useRef<ReturnType<typeof setTimeout>>(undefined);
  const selectId = useId();

  const option = options.find((candidate) => candidate.id === chosen) ?? options[0];
  const entry = entries[option.id] ?? firstEntry(option);
  const { rows, rir } = entry;
  const weighted = option.load.kind === "weight";
  const unit = option.load.kind === "hold" ? "giây" : "lần";
  const mainRows = rows.filter((row) => !row.warmup);
  const allDone = mainRows.length > 0 && mainRows.every((row) => row.done);

  async function save(next: Entry) {
    clearTimeout(delayed.current);
    const ticket = ++lastSave.current;
    setStatus("saving");
    let ok = false;
    try {
      const sets = next.rows.flatMap((row) => {
        const amount = toValue(row.amount);
        if (!row.done || amount === null) return [];
        return [{ kg: weighted ? toValue(row.kg) : null, amount, at: row.at, ...(row.warmup ? { warmup: true as const } : {}) }];
      });
      ({ ok } = await saveSets({ day, session, exercise: option.id, sets, rir: sets.length > 0 ? next.rir : null }));
    } catch (error) {
      console.error("Saving sets failed", error);
    }
    // A later save has the newer sets, so only its outcome counts.
    if (ticket === lastSave.current) setStatus(ok ? "saved" : "failed");
  }

  function update(next: Entry) {
    setEntries((current) => ({ ...current, [option.id]: next }));
    return next;
  }

  /** What is wrong with a row, or null when it can be saved. */
  function check(row: Row): string | null {
    const kg = toValue(row.kg);
    const amount = toValue(row.amount);
    if (weighted && (kg === null || kg < 0 || kg > 500 || kg % 0.25 !== 0)) return "Nhập số kí của hiệp này trước đã.";
    if (amount === null || !Number.isInteger(amount) || amount < 1 || amount > 600) return `Nhập số ${unit} của hiệp này trước đã.`;
    return null;
  }

  function toggle(index: number) {
    const row = rows[index];
    const wrong = row.done ? null : check(row);
    setProblem(wrong);
    if (wrong) return;

    const done = !row.done;
    const next = update({
      ...entry,
      rows: rows.map((other, i) => (i === index ? { ...other, done, at: done && live ? new Date().toISOString() : null } : other)),
    });
    void save(next);
    if (!live) return;
    if (done) {
      unlockSound();
      const left = next.rows.findIndex((other) => !other.done);
      const total = next.rows.filter((other) => other.warmup === next.rows[left]?.warmup).length;
      startRest(
        left === -1 ? "Rồi sang bài tiếp theo" : `Tiếp: ${rowName(next.rows, left).toLowerCase()}/${total}, ${option.name}`,
        row.warmup ? WARMUP_REST : rest,
      );
    } else {
      stopRest();
    }
  }

  function finishAll() {
    const wrong = rows.map((row) => (row.done ? null : check(row))).find((message) => message !== null) ?? null;
    setProblem(wrong);
    if (wrong) return;
    void save(update({ ...entry, rows: rows.map((row) => ({ ...row, done: true })) }));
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
    if (!next.rows[index].done || check(next.rows[index])) return;
    clearTimeout(delayed.current);
    delayed.current = setTimeout(() => void save(next), 600);
  }

  function changeRowCount(delta: 1 | -1) {
    const last = rows.at(-1);
    const next = update({
      ...entry,
      rows: delta === 1 ? [...rows, { kg: last?.kg ?? toText(option.kg), amount: last?.amount ?? toText(option.amount), done: false, at: null, warmup: false }] : rows.slice(0, -1),
    });
    if (last?.done && delta === -1) void save(next);
  }

  function addWarmup() {
    update({ ...entry, rows: [...warmupRows(toValue(mainRows[0]?.kg ?? "") ?? option.kg, option), ...rows].slice(0, MAX_SETS) });
  }

  function switchKind(index: number) {
    const next = update({ ...entry, rows: rows.map((row, i) => (i === index ? { ...row, warmup: !row.warmup } : row)) });
    if (rows[index].done) void save(next);
  }

  const rests = restsTaken(rows.map((row) => ({ kg: null, amount: 0, at: row.done ? row.at : null })));

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-3" data-logger={option.id}>
      {options.length > 1 ? (
        <label htmlFor={selectId} className="flex items-center justify-between gap-3 text-sm">
          <span className="shrink-0 text-muted">Bài đã tập</span>
          <select
            id={selectId}
            value={option.id}
            onChange={(event) => {
              setProblem(null);
              setStatus("idle");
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
        <div className="grid grid-cols-[2rem_1fr_1fr_3rem] gap-2 text-xs text-muted">
          <span />
          <span className="text-center">{weighted && option.load.kind === "weight" ? `kg (${option.load.hint})` : ""}</span>
          <span className="text-center">{unit}</span>
          <span className="text-center">Xong</span>
        </div>
        {rows.map((row, index) => (
          <div key={index}>
            <div className="grid grid-cols-[2rem_1fr_1fr_3rem] items-center gap-2">
              {weighted ? (
                <button
                  type="button"
                  aria-label={`${rowName(rows, index)}, đổi thành ${row.warmup ? "hiệp chính" : "khởi động"}`}
                  onClick={() => switchKind(index)}
                  className={`h-12 rounded-lg text-sm font-semibold ${row.warmup ? "bg-intense/10 text-intense" : "bg-muted/10 text-muted"}`}
                >
                  {row.warmup ? "KĐ" : rowName(rows, index).split(" ").at(-1)}
                </button>
              ) : (
                <span className="text-center text-sm font-semibold text-muted">{index + 1}</span>
              )}
              {weighted && option.load.kind === "weight" ? (
                <Stepper label={`${rowName(rows, index)}, số kí`} value={row.kg} step={option.load.grain} onChange={(value) => edit(index, "kg", value)} />
              ) : (
                <span className="text-center text-sm text-muted">Không tạ</span>
              )}
              <Stepper
                label={`${rowName(rows, index)}, số ${unit}`}
                value={row.amount}
                step={option.load.kind === "hold" ? 5 : 1}
                onChange={(value) => edit(index, "amount", value)}
              />
              <button
                type="button"
                aria-label={`${rowName(rows, index)} xong`}
                aria-pressed={row.done}
                onClick={() => toggle(index)}
                className={`flex h-12 items-center justify-center rounded-xl border-2 ${
                  row.done ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </button>
            </div>
            <RowNote side={row.kg === rows[index - 1]?.kg ? null : platesPerSide(toValue(row.kg), option.load)} rest={rests[index]} />
          </div>
        ))}
      </div>

      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}

      {weighted ? <p className="text-xs text-muted">Chạm số thứ tự để đổi hiệp đó thành khởi động (KĐ). Khởi động không tính vào kết quả.</p> : null}

      <div className="flex flex-wrap gap-2">
        {weighted && rows.every((row) => !row.warmup && !row.done) ? <SmallButton onClick={addWarmup}>Thêm khởi động</SmallButton> : null}
        {rows.length < MAX_SETS ? <SmallButton onClick={() => changeRowCount(1)}>Thêm hiệp</SmallButton> : null}
        {rows.length > 1 ? <SmallButton onClick={() => changeRowCount(-1)}>Bớt hiệp</SmallButton> : null}
        {allDone || live ? null : <SmallButton onClick={finishAll}>Xong cả bài</SmallButton>}
      </div>

      {allDone && option.load.kind !== "hold" ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Hiệp cuối còn làm thêm được mấy lần nữa?</legend>
          <div className="grid grid-cols-5 gap-2">
            {RESERVE.map((label, value) => (
              <button
                key={label}
                type="button"
                aria-pressed={rir === value}
                onClick={() => void save(update({ ...entry, rir: value }))}
                className={`h-11 rounded-xl border text-sm font-semibold ${rir === value ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div role="status" className="text-xs empty:hidden">
        {status === "saving" ? <span className="text-muted">Đang lưu…</span> : status === "saved" ? <span className="text-accent">Đã lưu</span> : null}
      </div>
      {status === "failed" ? (
        <div role="alert" className="flex items-center justify-between gap-3 text-sm text-danger">
          Chưa lưu được. Kiểm tra mạng rồi thử lại.
          <SmallButton onClick={() => void save(entry)}>Lưu lại</SmallButton>
        </div>
      ) : null}
    </div>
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

function Stepper({ label, value, step, onChange }: { label: string; value: string; step: number; onChange: (value: string) => void }) {
  const move = (delta: number) => onChange(toText(Math.max(0, (toValue(value) ?? 0) + delta)));
  const button = "flex w-8 shrink-0 items-center justify-center text-lg text-muted active:text-foreground";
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
