"use client";

import { useState } from "react";
import { readScreenshots, type ReadProgress, type ScreenshotReadings } from "@/lib/watch/read-screenshots";

function progressText(progress: ReadProgress): string {
  return progress.stage === "loading"
    ? "Đang tải bộ đọc ảnh, lần đầu khoảng 3 MB…"
    : `Đang đọc ảnh ${progress.index + 1}/${progress.total}…`;
}

const LOOK = {
  wide: "h-14 rounded-[18px] gap-2 bg-action text-lg font-bold text-action-foreground",
  /** Beside a heading that wraps: what the reading did gets a line of its own. */
  corner: "h-11 rounded-full gap-1.5 bg-fill pr-4 pl-3 text-sm font-semibold",
  quiet: "h-12 rounded-2xl gap-2 bg-fill text-sm font-semibold",
};

/** Picks Huawei Health pictures of any kind and hands over what was read in them. */
export function PhotoButton({
  maxDay,
  label = "Chọn ảnh",
  look = "wide",
  summary = [],
  onRead,
}: {
  maxDay: string;
  label?: string;
  look?: keyof typeof LOOK;
  /** What the last reading did, shown under the button. */
  summary?: readonly string[];
  onRead: (readings: ScreenshotReadings) => void;
}) {
  const [progress, setProgress] = useState<ReadProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = progress !== null;

  async function read(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    // Lets the same picture be picked again.
    input.value = "";
    if (files.length === 0) return;
    setFailed(false);
    try {
      onRead(await readScreenshots(files, maxDay, setProgress));
    } catch (error) {
      console.error("Reading screenshots failed", error);
      setFailed(true);
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className={look === "corner" ? "contents" : "flex flex-col gap-2"}>
      <label
        className={`flex cursor-pointer items-center justify-center transition-transform active:scale-[0.97] focus-within:ring-2 focus-within:ring-accent/40 ${LOOK[look]} ${
          busy ? "pointer-events-none opacity-50" : ""
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01" />
        </svg>
        {busy ? "Đang đọc…" : label}
        <input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(event) => read(event.target)} />
      </label>

      {/* Always mounted, so screen readers announce changes. */}
      <div role="status" className="basis-full text-sm empty:hidden">
        {progress ? <p className="text-muted">{progressText(progress)}</p> : null}
        {!busy && !failed ? summary.map((line) => <p key={line}>{line}</p>) : null}
      </div>
      {failed ? (
        <p role="alert" className="basis-full text-sm text-danger">
          Không đọc được ảnh. Kiểm tra mạng rồi thử lại, hoặc nhập tay.
        </p>
      ) : null}
    </div>
  );
}
