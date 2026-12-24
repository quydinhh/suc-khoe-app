"use client";

import { useState } from "react";

type Status = "idle" | "loading" | "failed";

/** Saves everything recorded so far as a file on this device. */
export function ExportButton() {
  const [status, setStatus] = useState<Status>("idle");

  async function save() {
    setStatus("loading");
    try {
      const response = await fetch("/api/export");
      // A session that has ended answers with the sign-in page.
      if (!response.ok || response.redirected) throw new Error(`Export answered ${response.status}`);
      const name = /filename="(.+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "suc-khoe.json";
      await handOver(new File([await response.blob()], name, { type: "application/json" }));
      setStatus("idle");
    } catch (error) {
      console.error("Export failed", error);
      setStatus("failed");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void save()}
        disabled={status === "loading"}
        className="h-12 w-full rounded-xl border border-border font-semibold text-accent active:opacity-80 disabled:opacity-50"
      >
        {status === "loading" ? "Đang chuẩn bị…" : "Tải dữ liệu về máy"}
      </button>
      {status === "failed" ? (
        <p role="alert" className="text-sm text-danger">
          Chưa tải được. Kiểm tra mạng rồi thử lại.
        </p>
      ) : null}
    </>
  );
}

/** An app on the iPhone Home Screen has no downloads, so there the share sheet saves the file. */
async function handOver(file: File): Promise<void> {
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Closing the sheet is the owner's choice, not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
