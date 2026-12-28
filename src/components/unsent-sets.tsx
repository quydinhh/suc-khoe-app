"use client";

import Link from "next/link";
import { useEffect } from "react";
import { saveSets } from "@/app/(app)/workouts/[session]/actions";
import { useSignInNeeded } from "@/lib/sign-in-again";
import { startSending, useAreSetsKept, useUnsent } from "@/lib/training/set-queue";

/** Sends the sets kept on the phone, on every screen, and says so when they have to wait. */
export function UnsentSets() {
  useEffect(() => startSending(saveSets), []);

  const stuck = useUnsent().filter(({ state }) => state !== "sending");
  const kept = useAreSetsKept();
  const signedOut = useSignInNeeded();
  if (stuck.length === 0) return null;
  const refused = stuck.find(({ state }) => state !== "waiting");
  const { day, session } = refused ?? stuck[0];
  return (
    <div role={refused ? "alert" : "status"} data-notice className="-mx-4 -mb-3 bg-stage px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] on-stage">
      <Link
        href={`/workouts/${session}?day=${day}`}
        className={`flex min-h-11 items-center rounded-2xl px-3.5 py-2 text-sm font-semibold ${refused ? "bg-danger/20 text-danger" : "bg-fill"}`}
      >
        {refused ? "Có hiệp tập chưa lưu được. Bấm để xem." : kept ? `Hiệp tập đã cất trong máy, ${signedOut ? "đăng nhập lại" : "có mạng"} sẽ tự gửi.` : "Máy hết chỗ lưu. Đừng đóng app cho tới khi có mạng."}
      </Link>
    </div>
  );
}
