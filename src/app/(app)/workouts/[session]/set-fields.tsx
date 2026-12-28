"use client";

import { useEffect, useId, useRef } from "react";
import type { Load } from "@/lib/training/loads";
import { rowName, rowProblem, toText, toValue, type Row } from "@/lib/training/set-rows";

/** Keeps the item in use in the middle of a strip that scrolls sideways. */
export function useCentered<Strip extends HTMLElement>(index: number) {
  const strip = useRef<Strip>(null);
  useEffect(() => {
    const item = strip.current?.children[index];
    if (strip.current && item instanceof HTMLElement) strip.current.scrollTo({ left: item.offsetLeft - (strip.current.clientWidth - item.clientWidth) / 2 });
  }, [index]);
  return strip;
}

function inShort({ kg, amount }: Row, load: Load): string {
  if (load.kind === "weight") return `${kg || "–"}×${amount || "–"}`;
  return `${amount || "–"} ${load.kind === "hold" ? "giây" : "lần"}`;
}

/** Every set of the lift with its numbers. Tapping one opens it. */
export function SetChips({ rows, load, index, onPick }: { rows: readonly Row[]; load: Load; index: number; onPick: (index: number) => void }) {
  const strip = useCentered<HTMLOListElement>(index);
  return (
    <ol ref={strip} aria-label="Các hiệp" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
      {rows.map((row, i) => {
        const broken = row.done && rowProblem(row, load) !== null;
        return (
          <li key={i} className="min-w-22 flex-1 shrink-0">
            <button
              type="button"
              aria-label={`${rowName(rows, i)}, ${inShort(row, load)}${row.done ? ", đã xong" : ""}`}
              aria-current={i === index ? "step" : undefined}
              onClick={() => onPick(i)}
              className={`flex h-15.5 w-full flex-col items-center justify-center rounded-2xl border-[2.5px] ${i === index ? "border-action" : broken ? "border-danger" : "border-transparent"} ${
                row.done ? "bg-accent text-accent-foreground" : "bg-surface"
              }`}
            >
              <span className={`text-xs ${row.done ? "" : "text-muted"}`}>{rowName(rows, i).replace("Khởi động", "Kh. động")}</span>
              <span className="display text-xl leading-6">{inShort(row, load)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** One large number with a button on either side of it, sized for tired hands. */
export function NumberCard({ name, label, value, step, onChange }: { name: string; label: string; value: string; step: number; onChange: (value: string) => void }) {
  const id = useId();
  const move = (delta: number) => onChange(toText(Math.max(0, (toValue(value) ?? 0) + delta)));
  const button = "flex h-13 items-center justify-center rounded-[14px] bg-fill active:opacity-70 short:h-11";
  return (
    <div className="rounded-[22px] bg-surface p-3 text-center focus-within:ring-2 focus-within:ring-accent">
      <label htmlFor={id} className="block text-sm text-muted">
        {name}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        value={value}
        placeholder="–"
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.target.select()}
        className="block h-15 w-full min-w-0 bg-transparent text-center display text-[3.75rem]! leading-none outline-none placeholder:text-muted short:h-11 short:text-[2.75rem]!"
      />
      <div className="mt-2 grid grid-cols-2 gap-2 short:mt-1">
        <button type="button" aria-label={`${label}, giảm`} onClick={() => move(-step)} className={button}>
          <Sign path="M5 12h14" />
        </button>
        <button type="button" aria-label={`${label}, tăng`} onClick={() => move(step)} className={button}>
          <Sign path="M5 12h14M12 5v14" />
        </button>
      </div>
    </div>
  );
}

function Sign({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
