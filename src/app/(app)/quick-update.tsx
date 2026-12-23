"use client";

import { useState, useTransition } from "react";
import { PhotoInboxButton } from "@/components/photo-inbox-button";
import { Card } from "@/components/ui";
import type { CardioSession } from "@/lib/activity-form";
import { rateToday } from "./checkin/actions";

type RatingName = "energy" | "soreness";
type Ratings = Record<RatingName, number | null>;

const QUESTIONS = [
  { name: "energy", legend: "Năng lượng", low: "Kiệt sức", high: "Rất khỏe" },
  { name: "soreness", legend: "Mỏi cơ", low: "Không mỏi", high: "Rất mỏi" },
] as const satisfies { name: RatingName; legend: string; low: string; high: string }[];

/** Everything still missing for today, each a tap or a picture away. Gone once the day is complete. */
export function QuickUpdate({
  today,
  needsNumbers,
  workout,
  energy,
  soreness,
}: {
  today: string;
  needsNumbers: boolean;
  /** Today's match or run while nothing is recorded of it. */
  workout: CardioSession | null;
  energy: number | null;
  soreness: number | null;
}) {
  const [picked, setPicked] = useState<Ratings>({ energy: null, soreness: null });
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const unrated = energy === null || soreness === null;
  if (!needsNumbers && !workout && !unrated) return null;

  function rate(name: RatingName, value: number) {
    setPicked((current) => ({ ...current, [name]: value }));
    setFailed(false);
    startTransition(async () => {
      const ok = await rateToday(name, value).then(
        (result) => result.ok,
        () => false,
      );
      if (ok) return;
      setFailed(true);
      setPicked((current) => ({ ...current, [name]: null }));
    });
  }

  const wanted = [
    needsNumbers ? "giấc ngủ và điểm sẵn sàng" : null,
    workout ? (workout === "football" ? "trận đấu khi đá xong" : "buổi chạy khi chạy xong") : null,
  ].filter((item) => item !== null);

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold">Cập nhật nhanh</h2>
      {wanted.length > 0 ? (
        <div className="flex flex-col gap-2">
          <PhotoInboxButton today={today} label="Chọn ảnh Huawei Health" />
          <p className="text-xs text-muted">Còn thiếu ảnh {wanted.join(", ")}. Chọn nhiều ảnh cùng lúc cũng được.</p>
        </div>
      ) : null}
      {unrated
        ? QUESTIONS.map(({ name, legend, low, high }) => {
            const value = picked[name] ?? { energy, soreness }[name];
            return (
              <fieldset key={name}>
                <legend className="flex w-full items-baseline justify-between text-sm font-medium">{legend}</legend>
                <div className="mt-1.5 grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button
                      key={rating}
                      type="button"
                      aria-pressed={value === rating}
                      onClick={() => rate(name, rating)}
                      className={`h-11 rounded-xl border font-semibold ${
                        value === rating ? "border-accent bg-accent text-accent-foreground" : "border-border bg-background"
                      }`}
                    >
                      {rating}
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted">
                  <span>{low}</span>
                  <span>{high}</span>
                </div>
              </fieldset>
            );
          })
        : null}
      {failed ? (
        <p role="alert" className="text-sm text-danger">
          Chưa lưu được. Kiểm tra mạng rồi chạm lại.
        </p>
      ) : null}
    </Card>
  );
}
