"use client";

import { useState, useTransition } from "react";
import { explainFailure } from "@/lib/sign-in-again";
import { connectClaude, disconnectClaude } from "./analysis-actions";

const BUTTON = "h-11 rounded-xl border border-border bg-background px-4 text-sm font-medium active:opacity-80 disabled:opacity-50";

/** The key exists in the clear only here, right after it is made. */
export function AnalysisKey({ connected }: { connected: boolean }) {
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const active = connected || key !== null;

  function run(work: () => Promise<string | null>) {
    startTransition(async () => {
      try {
        setMessage(await work());
      } catch (error) {
        console.error("Changing the analysis key failed", error);
        setMessage(explainFailure(error, "Chưa làm được. Thử lại nhé."));
      }
    });
  }

  function create() {
    if (connected && !window.confirm("Mã cũ sẽ hết tác dụng. Tạo mã mới?")) return;
    run(async () => {
      setKey(await connectClaude());
      return "Mã chỉ hiện một lần. Chép ngay nhé.";
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {key ? (
        <div className="flex gap-2">
          <input
            readOnly
            aria-label="Mã kết nối"
            value={key}
            onFocus={(event) => event.target.select()}
            className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-sm"
          />
          <button
            type="button"
            className={BUTTON}
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(key);
                return "Đã chép mã.";
              })
            }
          >
            Chép
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">{active ? "Đã có mã kết nối." : "Claude đọc số liệu và gửi nhận xét mỗi sáng."}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={create} className={BUTTON}>
          {active ? "Tạo mã mới" : "Tạo mã kết nối"}
        </button>
        {active ? (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await disconnectClaude();
                setKey(null);
                return "Đã ngắt kết nối.";
              })
            }
            className={`${BUTTON} text-danger`}
          >
            Ngắt kết nối
          </button>
        ) : null}
      </div>

      <p role="status" className="text-sm text-muted empty:hidden">
        {message}
      </p>
    </div>
  );
}
