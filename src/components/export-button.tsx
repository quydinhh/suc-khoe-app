"use client";

import { useState } from "react";
import { explainFailure } from "@/lib/sign-in-again";
import { SIGNED_OUT } from "@/lib/signed-out";
import { noteExportAction } from "@/app/(app)/export-actions";

/** Saves everything recorded so far as a file on this device. */
export function ExportButton() {
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    setLoading(true);
    setProblem(null);
    try {
      const response = await fetch("/api/export");
      // A session that has ended answers with the sign-in page.
      if (response.redirected) throw new Error(SIGNED_OUT);
      if (!response.ok) throw new Error(`Export answered ${response.status}`);
      const name = /filename="(.+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "suc-khoe.json";
      const text = await response.text();
      // A copy that was cut off is worse than none: this throws on one.
      JSON.parse(text);
      const saved = await handOver(new File([text], name, { type: "application/json" }));
      // The file is what matters: without this the app only asks for a copy again too early.
      if (saved) await noteExportAction().catch((error: unknown) => console.error("The export was not noted", error));
    } catch (error) {
      console.error("Export failed", error);
      setProblem(explainFailure(error, "Chưa tải được. Kiểm tra mạng rồi thử lại."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void save()}
        disabled={loading}
        className="h-12 w-full rounded-xl border border-border font-semibold text-accent active:opacity-80 disabled:opacity-50"
      >
        {loading ? "Đang chuẩn bị…" : "Tải dữ liệu về máy"}
      </button>
      {problem ? (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </>
  );
}

/** An app on the iPhone Home Screen has no downloads, so there the share sheet saves the file. False when the owner closes it. */
async function handOver(file: File): Promise<boolean> {
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      // Closing the sheet is the owner's choice, not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
