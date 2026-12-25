"use client";

import { useOptimistic, useState, useTransition } from "react";
import { explainFailure } from "@/lib/sign-in-again";
import type { Feeling } from "@/lib/training/readiness";
import { setFeeling } from "../checkin/actions";

const OPTIONS = [
  { value: "tired", label: "Tôi thấy mệt" },
  { value: "pain", label: "Tôi đang đau" },
] as const satisfies { value: Feeling; label: string }[];

const FAILED = "Chưa lưu được. Kiểm tra mạng rồi chạm lại.";

/** Optional: the app judges the day by itself, these lower it when the numbers miss something. */
export function FeelingButtons({ feeling }: { feeling: Feeling | null }) {
  const [shown, setShown] = useOptimistic(feeling);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function choose(value: Feeling) {
    const next = shown === value ? null : value;
    setError(null);
    startTransition(async () => {
      setShown(next);
      try {
        if (!(await setFeeling(next)).ok) setError(FAILED);
      } catch (failure) {
        setError(explainFailure(failure, FAILED));
      }
    });
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={shown === value}
            onClick={() => choose(value)}
            className={`min-h-11 rounded-xl border px-3 text-sm font-medium ${
              shown === value ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
