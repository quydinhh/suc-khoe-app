"use client";

import { useEffect, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { Dock, OneTap, useIsResting } from "@/components/dock";
import { Cues, ExerciseFigure, ExerciseThumb, MuscleChips } from "@/components/exercise";
import { Fold, Rows } from "@/components/rows";
import { Stage, StageBar, StageLabel } from "@/components/stage";
import { buttonClass, ButtonLink, Card } from "@/components/ui";
import { startRest, stopRest } from "@/lib/rest-timer";
import { useSignInNeeded } from "@/lib/sign-in-again";
import { unlockSound } from "@/lib/sound";
import { exercisePictures, type ExerciseId } from "@/lib/training/exercises";
import { countsPerSide, platesPerSide } from "@/lib/training/loads";
import type { LoggerSetup } from "@/lib/training/logger-options";
import { formatKg, MAX_SETS, restsTaken } from "@/lib/training/progression";
import { dropUnsent, saveSetsSoon, useAreSetsKept, useUnsent, type SetsToSave } from "@/lib/training/set-queue";
import { brokenRow, finishedSets, firstEntry, nextRow, oddWeight, progressOf, rowName, rowProblem, toText, toValue, unitOf, warmupRows, type Entry } from "@/lib/training/set-rows";
import { liftAfter, liftInProgress } from "@/lib/training/workout-flow";
import { NumberCard, SetChips, useCentered } from "./set-fields";

/** The pause after typing before a finished set is sent again. */
const TYPING_MS = 600;

/** Warm-up sets need no more than a minute or so. */
const WARMUP_REST = [45, 60] as const;

const RESERVE = ["0", "1", "2", "3", "4+"];

/** One lift of the guide, with everything its set table needs. */
export type LiftItem = LoggerSetup & {
  /** The exercise the guide names. */
  exercise: ExerciseId;
  /** "3 × 6–8, nghỉ 2–3 phút" */
  target: string;
  /** When to take which other exercise. */
  notes: Partial<Record<ExerciseId, string>>;
};

/** What is open on a lift besides its next set. Starts over with every finished one. */
type Focus = { row: number | null; problem: string | null; deleting: boolean };
const NEXT_SET: Focus = { row: null, problem: null, deleting: false };

const small = "h-11 rounded-2xl bg-fill px-3.5 text-sm font-medium active:opacity-80";

/**
 * The strength workout, one lift at a time. The proposed numbers are already
 * filled in, so a set done as planned takes a single tap: it saves that set,
 * starts the rest and leads on to what comes next.
 */
export function Lifts({
  day,
  session,
  live,
  back,
  items,
  title,
  subtitle,
  advice,
  children,
}: {
  day: string;
  session: SetsToSave["session"];
  /** Logging as it happens, rather than filling in an earlier day. */
  live: boolean;
  back: { href: string; label: string };
  items: readonly LiftItem[];
  title: string;
  subtitle: string;
  /** How hard to go. On top until the first set is done. */
  advice: ReactNode;
  /** What comes before and after the lifts. */
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<Partial<Record<ExerciseId, Entry>>>({});
  /** The exercise done instead of the one the guide names. */
  const [chosen, setChosen] = useState<Partial<Record<ExerciseId, ExerciseId>>>({});
  /** The lift the owner went to. Without one the workout shows where it is. */
  const [picked, setPicked] = useState<number | null>(null);
  const [focus, setFocus] = useState(NEXT_SET);
  const [touched, setTouched] = useState<ExerciseId | null>(null);

  // What waits on the phone is newer than what the server had when it sent this page.
  const waiting = useUnsent().filter((sets) => sets.day === day);
  const [kept, setKept] = useState<Partial<Record<ExerciseId, SetsToSave>>>({});
  const news = waiting.filter((sets) => kept[sets.exercise] !== sets);
  if (news.length > 0) setKept({ ...kept, ...Object.fromEntries(news.map((sets) => [sets.exercise, sets])) });
  const areKept = useAreSetsKept();
  const signedOut = useSignInNeeded();

  // Coming back to the workout leads to where it is, not to the lift that was looked at last.
  useEffect(() => (live ? () => setPicked(null) : undefined), [live]);

  const lifts = items.map((item, order) => {
    const id = chosen[item.exercise] ?? item.initial;
    const option = item.options.find((candidate) => candidate.id === id) ?? item.options[0];
    const entry = entries[option.id] ?? firstEntry({ ...option, saved: kept[option.id] ?? option.saved });
    return { order, item, option, entry, name: option.name, ...progressOf(entry, option.load) };
  });

  const at = picked ?? (live ? liftInProgress(lifts)?.order : undefined) ?? 0;
  const { item, option, entry, name, asks, done } = lifts[at];
  const { load } = option;
  const { rows, rir } = entry;
  const unsent = waiting.find(({ exercise }) => exercise === option.id);
  const following = liftAfter(lifts, at);
  const begun = lifts.some((lift) => lift.entry.rows.some((row) => row.done));

  const next = nextRow(rows);
  const last = rows.length - 1;
  const index = Math.min(focus.row ?? next ?? last, last);
  const row = rows[index];
  /** A finished set was opened again. */
  const fixing = focus.row !== null && row.done;
  const problem = row.done ? rowProblem(row, load) : focus.problem;
  const unit = unitOf(load);

  // The next lift often starts where the phone has no network.
  if (following) preload(exercisePictures(following.option.id).motion, { as: "image" });

  function show(order: number | null) {
    setPicked(order);
    setFocus(NEXT_SET);
    window.scrollTo({ top: 0 });
  }

  function update(changed: Entry): Entry {
    setEntries((current) => ({ ...current, [option.id]: changed }));
    return changed;
  }

  /** Every way of saving ends here, so a finished set is never sent with a number missing. */
  function save(changed: Entry, delay = 0) {
    if (brokenRow(changed.rows, load) !== null) return;
    const sets = finishedSets(changed.rows, load);
    saveSetsSoon({ day, session, exercise: option.id, perSide: countsPerSide(load), sets, rir: sets.length > 0 ? changed.rir : null }, delay);
    setTouched(option.id);
  }

  /** Opens the first of the given sets that cannot be saved. */
  function isBlocked(indexes: readonly number[]): boolean {
    const broken = indexes.find((candidate) => rowProblem(rows[candidate], load) !== null);
    if (broken === undefined) return false;
    setFocus({ row: broken, problem: rowProblem(rows[broken], load), deleting: false });
    return true;
  }

  const finished = rows.flatMap((other, i) => (other.done ? [i] : []));

  function finishSet() {
    if (isBlocked([index, ...finished])) return;
    const changed = update({ ...entry, rows: rows.map((other, i) => (i === index ? { ...other, done: true, at: live ? new Date().toISOString() : null } : other)) });
    save(changed);
    setFocus(NEXT_SET);
    // The keyboard would cover what comes next.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    if (!live) return;

    unlockSound();
    const progress = progressOf(changed, load);
    // One more set after the answer: it may have changed, so the lift stays open.
    if (progress.done && !progress.asks && load.kind !== "hold") setPicked(at);
    else if (progress.done && !progress.asks) show(null);
    else setPicked(null);

    const upNext = nextRow(changed.rows);
    const href = `/workouts/${session}?day=${day}`;
    if (upNext !== null) {
      const total = changed.rows.filter((other) => other.warmup === changed.rows[upNext].warmup).length;
      startRest(`Tiếp: ${rowName(changed.rows, upNext).toLowerCase()}/${total}, ${name}`, row.warmup ? WARMUP_REST : item.rest, href);
    } else if (following && !following.done) {
      startRest(`Tiếp: ${following.name}`, item.rest, href);
    } else {
      stopRest();
    }
  }

  function reopenSet() {
    if (isBlocked(finished.filter((i) => i !== index))) return;
    save(update({ ...entry, rows: rows.map((other, i) => (i === index ? { ...other, done: false, at: null } : other)) }));
    setFocus(NEXT_SET);
    setPicked(at);
    if (live) stopRest();
  }

  function finishAll() {
    if (isBlocked(rows.map((_, i) => i))) return;
    save(update({ ...entry, rows: rows.map((other) => ({ ...other, done: true })) }));
    setFocus(NEXT_SET);
  }

  function answer(value: number) {
    const isFirst = rir === null;
    save(update({ ...entry, rir: value }));
    // A corrected answer changes nothing else on the screen.
    if (isFirst && live && following) show(null);
  }

  function edit(field: "kg" | "amount", value: string) {
    setFocus({ ...focus, problem: null, deleting: false });
    const changed = update({
      ...entry,
      rows: rows.map((other, i) => {
        if (i === index) return { ...other, [field]: value };
        // The weight usually stays the same for the sets still to come.
        return field === "kg" && !row.warmup && i > index && !other.done && !other.warmup ? { ...other, kg: value } : other;
      }),
    });
    if (row.done) save(changed, TYPING_MS);
  }

  function addSet() {
    const above = rows.at(-1);
    update({
      ...entry,
      rows: [...rows, { kg: above?.kg ?? toText(option.kg), amount: above?.amount ?? toText(option.amount), done: false, at: null, warmup: false }],
    });
    setFocus(NEXT_SET);
  }

  function removeSet() {
    if (rows[last].done && !focus.deleting) {
      setFocus({ ...focus, deleting: true });
      return;
    }
    const changed = update({ ...entry, rows: rows.slice(0, -1) });
    if (rows[last].done) save(changed);
    setFocus(NEXT_SET);
  }

  function addWarmup() {
    const main = rows.find((other) => !other.warmup);
    update({ ...entry, rows: [...warmupRows(toValue(main?.kg ?? "") ?? option.kg, load), ...rows].slice(0, MAX_SETS) });
    setFocus(NEXT_SET);
  }

  function switchKind() {
    const changed = update({ ...entry, rows: rows.map((other, i) => (i === index ? { ...other, warmup: !other.warmup } : other)) });
    setFocus({ ...NEXT_SET, row: index });
    if (row.done) save(changed);
  }

  /** Gives up what the server refused and shows what it has. */
  function discard() {
    dropUnsent({ day, exercise: option.id });
    setKept((current) => ({ ...current, [option.id]: undefined }));
    setEntries((current) => ({ ...current, [option.id]: undefined }));
    setFocus(NEXT_SET);
  }

  const reserve = (
    <div className="grid grid-cols-5 gap-2">
      {RESERVE.map((label, value) => (
        <button
          key={label}
          type="button"
          aria-pressed={rir === value}
          onClick={() => answer(value)}
          className={`h-14 rounded-[18px] text-lg font-bold ${rir === value ? "bg-accent text-accent-foreground" : "bg-fill"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="contents" data-logger={option.id}>
      <Stage opened>
        <StageBar back={back}>
          <span className="text-sm text-muted">
            Bài {at + 1}/{lifts.length}
          </span>
        </StageBar>
        <StageLabel title={title}>{subtitle}</StageLabel>
        <ExerciseFigure key={option.id} id={option.id} className={begun ? "h-59 short:h-32" : "h-44 short:h-24"} />
        <h2 className="relative display text-[min(2.375rem,9.2vw)] leading-[1.12] tracking-normal text-balance uppercase">{name}</h2>
        <p className="text-sm text-muted">
          {item.target}
          {option.last ? <> · Lần trước {option.last}</> : null}
        </p>
        {begun ? null : <div className="mt-2 empty:hidden">{advice}</div>}
      </Stage>

      <SetChips rows={rows} load={load} index={index} onPick={(picked) => setFocus({ ...NEXT_SET, row: picked })} />

      <div className={`grid gap-2 ${load.kind === "weight" ? "grid-cols-2" : ""}`}>
        {load.kind === "weight" ? (
          <NumberCard name={`kg ${load.hint}`} label={`${rowName(rows, index)}, số kí`} value={row.kg} step={load.grain} onChange={(value) => edit("kg", value)} />
        ) : null}
        <NumberCard name={unit} label={`${rowName(rows, index)}, số ${unit}`} value={row.amount} step={load.kind === "hold" ? 5 : 1} onChange={(value) => edit("amount", value)} />
      </div>

      <div className="flex flex-col gap-1 px-1 text-sm">
        {problem ? (
          <p role="alert" className="text-danger">
            {problem}
          </p>
        ) : null}
        <Question text={oddWeight(row, option, load)} />
        <div className="flex min-h-5 flex-wrap justify-between gap-x-3 text-muted">
          <span>{setNote(platesPerSide(toValue(row.kg), load), restsTaken(rows.map((other) => ({ kg: null, amount: 0, at: other.done ? other.at : null })))[index])}</span>
          <span role="status">
            {unsent?.state === "sending" ? (
              "Đang lưu…"
            ) : unsent?.state === "waiting" ? (
              <span className="text-warn">{areKept ? `Đã cất trong máy, ${signedOut ? "đăng nhập lại" : "có mạng"} sẽ tự gửi.` : "Máy hết chỗ lưu. Đừng đóng app cho tới khi có mạng."}</span>
            ) : touched === option.id && !unsent && brokenRow(rows, load) === null ? (
              <span className="text-accent">Đã lưu</span>
            ) : null}
          </span>
        </div>
        {unsent?.state === "invalid" || unsent?.state === "outdated" ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-danger">
            <p className="basis-full">{unsent.state === "outdated" ? "Cách ghi số kí của bài này đã đổi. Bỏ rồi ghi lại nhé." : "Máy chủ không nhận các hiệp này. Xem lại số rồi gửi lại."}</p>
            {unsent.state === "invalid" ? (
              <button type="button" onClick={() => save(entry)} className={small}>
                Gửi lại
              </button>
            ) : null}
            <button type="button" onClick={discard} className={small}>
              Bỏ
            </button>
          </div>
        ) : null}
        <p>
          <span className="text-muted">Đề xuất: </span>
          <span className="font-semibold">{option.suggested}.</span> <span className="text-muted">{option.reason}</span>
        </p>
      </div>

      {done && rir !== null && load.kind !== "hold" ? (
        <Card>
          <fieldset>
            <legend className="mb-2.5 font-semibold">Hiệp cuối còn làm thêm được</legend>
            {reserve}
          </fieldset>
        </Card>
      ) : null}

      <LiftStrip lifts={lifts} at={at} onPick={show} />

      <Rows key={option.id}>
        <Fold title="Kỹ thuật">
          <div className="flex flex-col gap-3">
            <Cues id={option.id} />
            <MuscleChips id={option.id} />
          </div>
        </Fold>
        {item.options.length > 1 ? (
          <Fold title="Đổi bài khác">
            <ul className="flex flex-col gap-1">
              {item.options.map(({ id, name: other }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === option.id}
                    onClick={() => {
                      setChosen((current) => ({ ...current, [item.exercise]: id }));
                      setTouched(null);
                      show(at);
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl py-1.5 text-left active:opacity-70"
                  >
                    <ExerciseThumb id={id} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{other}</span>
                      <span className="block text-sm text-muted">{id === option.id ? "Đang tập bài này" : (item.notes[id] ?? "Bài trong giáo án")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Fold>
        ) : null}
        <Fold title="Thêm, bớt hiệp" value={`${rows.length} hiệp`}>
          <div className="flex flex-wrap gap-2">
            {rows.length < MAX_SETS ? (
              <button type="button" onClick={addSet} className={small}>
                Thêm hiệp
              </button>
            ) : null}
            {rows.length > 1 ? (
              <button type="button" onClick={removeSet} className={small}>
                {focus.deleting ? `Xóa ${rowName(rows, last).toLowerCase()}?` : "Bớt hiệp"}
              </button>
            ) : null}
            {load.kind === "weight" && rows.every((other) => !other.warmup && !other.done) ? (
              <button type="button" onClick={addWarmup} className={small}>
                Thêm khởi động
              </button>
            ) : null}
            {load.kind === "weight" ? (
              <button type="button" onClick={switchKind} className={small}>
                {rowName(rows, index)} là {row.warmup ? "hiệp chính" : "khởi động"}
              </button>
            ) : null}
          </div>
        </Fold>
      </Rows>

      {begun && advice ? <Card>{advice}</Card> : null}
      {children}

      <Dock label="Ghi hiệp">
        <OneTap>
          {fixing ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={reopenSet} className={buttonClass("quiet")}>
                Bỏ dấu xong
              </button>
              <button type="button" onClick={() => setFocus(NEXT_SET)} className={buttonClass("quiet")}>
                Sửa xong
              </button>
            </div>
          ) : asks ? (
            <fieldset>
              <legend className="mb-2.5 font-semibold">Hiệp cuối còn làm thêm được mấy lần nữa?</legend>
              {reserve}
            </fieldset>
          ) : next === null ? (
            following ? (
              <MainButton onClick={() => show(following.order)}>Sang bài tiếp theo</MainButton>
            ) : (
              <ButtonLink href={live ? "/" : "/plan"}>Xong buổi tập</ButtonLink>
            )
          ) : (
            <div className="flex gap-2">
              {live ? null : (
                <button type="button" onClick={finishAll} className={`${buttonClass("quiet")} basis-2/5`}>
                  Xong cả bài
                </button>
              )}
              <MainButton onClick={finishSet}>Xong {rowName(rows, index).toLowerCase()}</MainButton>
            </div>
          )}
        </OneTap>
      </Dock>
    </div>
  );
}

/** Quiet while there is still a rest to take. */
function MainButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`${buttonClass(useIsResting() ? "quiet" : "main")} text-lg! font-bold!`}>
      {children}
    </button>
  );
}

function LiftStrip({ lifts, at, onPick }: { lifts: readonly { order: number; name: string; done: boolean; option: { id: ExerciseId } }[]; at: number; onPick: (order: number) => void }) {
  const strip = useCentered<HTMLOListElement>(at);
  return (
    <ol ref={strip} aria-label="Các bài trong buổi" className="relative -mx-4 flex gap-2.5 overflow-x-auto px-4 py-1.5 [scrollbar-width:none]">
      {lifts.map(({ order, name, done, option }) => (
        <li key={order} className="shrink-0">
          <button
            type="button"
            aria-label={`${name}${done ? ", đã xong" : ""}`}
            aria-current={order === at ? "step" : undefined}
            onClick={() => onPick(order)}
            className={`relative block overflow-hidden rounded-2xl ${order === at ? "ring-3 ring-action" : ""}`}
          >
            <ExerciseThumb id={option.id} className="h-16 w-16" />
            {done ? (
              <span className="absolute inset-0 flex items-center justify-center bg-stage/80 on-stage">
                <svg viewBox="0 0 24 24" className="h-7 w-7 text-accent" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 12.5 4.5 4.5L19 7.5" />
                </svg>
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ol>
  );
}

function Question({ text }: { text: string | null }) {
  return text === null ? null : (
    <p role="status" className="text-warn">
      {text}
    </p>
  );
}

/** What to load on the bar, and how long the pause before this set was. */
function setNote(side: number | null, rest: number | null): string {
  const parts = [
    side === null ? null : side === 0 ? "Chỉ thanh đòn" : `Mỗi bên ${formatKg(side)}`,
    rest === null ? null : `đã nghỉ ${formatRestTaken(rest)} trước hiệp này`,
  ].filter((part) => part !== null);
  const text = parts.join(", ");
  return text === "" ? "" : text[0].toUpperCase() + text.slice(1);
}

function formatRestTaken(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes === 0 ? `${seconds} giây` : `${minutes} phút ${String(seconds % 60).padStart(2, "0")} giây`;
}
